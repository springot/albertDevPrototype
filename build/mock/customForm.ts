import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import type { Plugin } from "vite";
import {
  CURVE_FREQUENCIES,
  type CurveQuery,
  type CurveResult,
  type FormDefinition,
  type FormEntry,
  type SavedFormEntry
} from "../../src/views/form/customForm/model";
import { readJson, RequestError, sendJson } from "./localRequest";

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function validateDefinition(value: unknown): FormDefinition {
  if (!isObject(value) || !Array.isArray(value.rules) || !isObject(value.options)) {
    throw new RequestError(400, "表单配置格式不正确");
  }
  return { rules: value.rules, options: value.options };
}

function validateEntry(value: unknown): FormEntry {
  if (
    !isObject(value) ||
    typeof value.revision !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.revision) ||
    !isObject(value.values)
  ) {
    throw new RequestError(400, "填写数据格式不正确");
  }
  const { revision, values, curveQueries } = value;
  if (curveQueries === undefined) return { revision, values };
  if (!isObject(curveQueries)) throw new RequestError(400, "曲线查询记录格式不正确");
  return {
    revision,
    values,
    curveQueries: Object.fromEntries(Object.entries(curveQueries).map(([id, query]) => [id, resolveCurveQuery(query)]))
  };
}

function validateSavedEntry(value: unknown): SavedFormEntry {
  if (!isObject(value) || typeof value.savedAt !== "string" || !Number.isFinite(Date.parse(value.savedAt))) {
    throw new Error("填写记录缺少有效的保存时间");
  }
  return { ...validateEntry(value), savedAt: value.savedAt };
}

function getRevision(definition: FormDefinition) {
  const json = JSON.stringify(definition, (_key, value) =>
    isObject(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map(key => [key, value[key]])
        )
      : value
  );
  return createHash("sha256").update(json).digest("hex");
}

async function readLocalFile<T>(path: string, validate: (value: unknown) => T) {
  try {
    return validate(JSON.parse(await readFile(path, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error("无法读取本地表单文件");
  }
}

async function writeLocalFile(path: string, data: FormDefinition | SavedFormEntry) {
  const directory = dirname(path);
  const temporaryPath = resolve(directory, `${basename(path)}.${randomUUID()}.local`);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, { flag: "wx" });
    await rename(temporaryPath, path);
  } finally {
    await rm(temporaryPath, { force: true });
  }
}

const sampleCurves = [
  { name: "机组功率", baseline: 65, amplitude: 13 },
  { name: "耗气量", baseline: 120, amplitude: 24 }
];

function resolveCurveQuery(value: unknown): CurveQuery {
  if (!isObject(value)) throw new RequestError(400, "曲线查询参数格式不正确");
  const { name, start, end, frequency } = value;
  if (typeof name !== "string" || !name.trim()) throw new RequestError(400, "请输入曲线名称");
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    Math.max(Math.abs(start), Math.abs(end)) > 8.64e12 ||
    start >= end
  ) {
    throw new RequestError(400, "结束时间必须晚于开始时间");
  }
  if (typeof frequency !== "number" || !CURVE_FREQUENCIES.some(option => option.value === frequency)) {
    throw new RequestError(400, "请选择有效的频率");
  }
  return { name: name.trim().toLowerCase(), start, end, frequency };
}

function querySampleCurves(value: unknown): CurveResult {
  const { name, start, end, frequency } = resolveCurveQuery(value);
  const curves = sampleCurves.filter(curve => curve.name.toLowerCase().includes(name));
  if (!curves.length) return { timestamps: [], series: [] };

  const count = Math.floor((end - start) / frequency) + 1;
  if (count > 10000) throw new RequestError(400, "查询点数超过 10,000，请缩短日期范围或降低频率");
  const timestamps = Array.from({ length: count }, (_, index) => start + index * frequency);
  const series = curves.map(curve => ({
    name: curve.name,
    values: timestamps.map(time => {
      const signal = Math.sin(time / 28600) + 0.35 * Math.cos(time / 3500);
      return Number((curve.baseline + curve.amplitude * signal).toFixed(2));
    })
  }));
  return { timestamps, series };
}

export function customFormLocalPlugin(): Plugin {
  return {
    name: "vite-plugin-custom-form-local",
    apply: "serve",
    configureServer(server) {
      const definitionPath = resolve(server.config.root, "local-data/custom-form.json");
      const entryPath = resolve(server.config.root, "local-data/custom-form-data.json");
      const endpoint = `${server.config.base}mock/customForm`;
      let pendingWrite = Promise.resolve();

      // 配置与填写数据共用写入顺序，避免切换配置时保存到错误的版本。
      function queueWrite<T>(task: () => Promise<T>) {
        const write = pendingWrite.then(task);
        pendingWrite = write.then(
          () => undefined,
          () => undefined
        );
        return write;
      }

      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0];
        const definition = path === `${endpoint}/definition`;
        const filling = path === `${endpoint}/entry`;
        const curve = path === `${endpoint}/curve`;
        if (!definition && !filling && !curve) return next();

        try {
          if (definition && req.method === "GET") {
            return sendJson(res, { definition: await readLocalFile(definitionPath, validateDefinition) });
          }
          if (filling && req.method === "GET") {
            const savedDefinition = await readLocalFile(definitionPath, validateDefinition);
            if (!savedDefinition?.rules.length) return sendJson(res, { form: null });
            const revision = getRevision(savedDefinition);
            const entry = await readLocalFile(entryPath, validateSavedEntry);
            return sendJson(res, {
              form: { definition: savedDefinition, revision, entry: entry?.revision === revision ? entry : null }
            });
          }
          if (req.method !== "POST") {
            res.setHeader("Allow", curve ? "POST" : "GET, POST");
            throw new RequestError(405, "请求方式不受支持");
          }
          const body = await readJson(req);
          if (curve) return sendJson(res, querySampleCurves(body));
          if (definition) {
            const configuration = validateDefinition(body);
            await queueWrite(() => writeLocalFile(definitionPath, configuration));
            return sendJson(res, { saved: true });
          }

          const entry = validateEntry(body);
          const savedAt = await queueWrite(async () => {
            const configuration = await readLocalFile(definitionPath, validateDefinition);
            if (!configuration?.rules.length || getRevision(configuration) !== entry.revision) {
              throw new RequestError(409, "表单配置已变更，请刷新填写页后重新填写");
            }
            const savedAt = new Date().toISOString();
            await writeLocalFile(entryPath, { ...entry, savedAt });
            return savedAt;
          });
          sendJson(res, { savedAt });
        } catch (error) {
          if (error instanceof RequestError) return sendJson(res, { message: error.message }, error.status);
          const action = req.method === "GET" ? "读取" : "写入";
          const message = curve ? "无法查询曲线数据" : `无法${action}本地${definition ? "表单配置" : "填写数据"}`;
          sendJson(res, { message }, 500);
        }
      });
    }
  };
}
