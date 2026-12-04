import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import type { Plugin } from "vite";
import {
  CURVE_FREQUENCIES,
  type CurveQuery,
  type CurveResult,
  type FormDefinition,
  type FormEntry,
  type FormRecordInput,
  type SavedFormEntry,
  type SavedFormRecord
} from "../../src/views/form/customForm/model";
import { readJson, RequestError, sendJson } from "./localRequest";

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const recordIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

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

function recordNames(value: unknown) {
  if (
    !isObject(value) ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    typeof value.code !== "string" ||
    !value.code.trim()
  ) {
    throw new RequestError(400, "请填写表单名称和表单编码");
  }
  return { name: value.name.trim(), code: value.code.trim() };
}

function validateRecord(value: unknown): SavedFormRecord {
  if (!isObject(value) || typeof value.id !== "string" || !recordIdPattern.test(value.id)) throw new Error("表单记录编号无效");
  return { ...validateSavedEntry(value), ...recordNames(value), id: value.id, definition: validateDefinition(value.definition) };
}

const summarizeRecord = ({ id, name, code, savedAt }: SavedFormRecord) => ({ id, name, code, savedAt });

function getRevision(definition: FormDefinition) {
  // 对象键排序后再计算版本号，避免仅因字段顺序变化而判断表单配置已变更。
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

async function writeLocalFile(path: string, data: FormDefinition | SavedFormEntry | SavedFormRecord) {
  // 先写入同目录临时文件，写完后再替换正式文件，避免读取到未写完的 JSON。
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

async function listRecords(directory: string) {
  // 列表只返回名称、编码等摘要，表单定义和填写值在预览时按 ID 读取。
  const files = await readdir(directory).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const records = [];
  for (const file of files) {
    if (!file.endsWith(".json") || !recordIdPattern.test(file.slice(0, -5))) continue;
    const record = await readLocalFile(resolve(directory, file), validateRecord);
    if (record) records.push(summarizeRecord(record));
  }
  return records.sort((left, right) => right.savedAt.localeCompare(left.savedAt));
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
  // 本地演示接口按查询区间和采样间隔生成曲线点，供填写和报告预览复用。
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
      const recordsDirectory = resolve(server.config.root, "local-data/form-records");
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
        const url = new URL(req.url ?? "/", "http://localhost");
        const path = url.pathname;
        const definition = path === `${endpoint}/definition`;
        const filling = path === `${endpoint}/entry`;
        const curve = path === `${endpoint}/curve`;
        const records = path === `${endpoint}/records`;
        const recordDetail = path === `${endpoint}/record`;
        if (!definition && !filling && !curve && !records && !recordDetail) return next();

        try {
          if (records && req.method === "GET") return sendJson(res, { records: await listRecords(recordsDirectory) });
          if (recordDetail && req.method === "GET") {
            const id = url.searchParams.get("id") ?? "";
            const record =
              recordIdPattern.test(id) && (await readLocalFile(resolve(recordsDirectory, `${id}.json`), validateRecord));
            if (!record) throw new RequestError(404, "表单记录不存在");
            return sendJson(res, { record });
          }
          if (definition && req.method === "GET") {
            return sendJson(res, { definition: await readLocalFile(definitionPath, validateDefinition) });
          }
          if (filling && req.method === "GET") {
            const savedDefinition = await readLocalFile(definitionPath, validateDefinition);
            if (!savedDefinition?.rules.length) return sendJson(res, { form: null });
            const revision = getRevision(savedDefinition);
            const entry = url.searchParams.has("blank") ? null : await readLocalFile(entryPath, validateSavedEntry);
            return sendJson(res, {
              form: { definition: savedDefinition, revision, entry: entry?.revision === revision ? entry : null }
            });
          }
          if (req.method !== "POST" || recordDetail) {
            res.setHeader("Allow", recordDetail ? "GET" : curve ? "POST" : "GET, POST");
            throw new RequestError(405, "请求方式不受支持");
          }
          const body = await readJson(req);
          if (curve) return sendJson(res, querySampleCurves(body));
          if (definition) {
            const configuration = validateDefinition(body);
            await queueWrite(() => writeLocalFile(definitionPath, configuration));
            return sendJson(res, { saved: true });
          }

          if (records) {
            const entry: FormRecordInput = { ...recordNames(body), ...validateEntry(body) };
            const record = await queueWrite(async () => {
              const configuration = await readLocalFile(definitionPath, validateDefinition);
              if (!configuration?.rules.length || getRevision(configuration) !== entry.revision) {
                throw new RequestError(409, "表单配置已变更，请重新打开新增表单记录");
              }
              // 记录保留填写时的表单定义，之后修改设计配置也能按旧结构预览。
              const record = { ...entry, id: randomUUID(), savedAt: new Date().toISOString(), definition: configuration };
              await writeLocalFile(resolve(recordsDirectory, `${record.id}.json`), record);
              return summarizeRecord(record);
            });
            return sendJson(res, { record }, 201);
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
