import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename, dirname, resolve } from "node:path";
import type { Plugin } from "vite";
import { CURVE_FREQUENCIES, type CurveQuery, type CurveResult, type FormDefinition } from "../../src/views/form/customForm/model";

class RequestError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function validateDefinition(value: unknown): FormDefinition {
  if (!isObject(value) || !Array.isArray(value.rules) || !isObject(value.options)) {
    throw new RequestError(400, "表单配置格式不正确");
  }
  return { rules: value.rules, options: value.options };
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
    throw new RequestError(415, "请提交 JSON 数据");
  }
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) {
    throw new RequestError(403, "请从项目页面提交请求");
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > 2 * 1024 * 1024) {
      req.resume();
      throw new RequestError(413, "请求数据超过 2 MB");
    }
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "请求 JSON 格式不正确");
  }
}

async function readDefinition(path: string) {
  try {
    return validateDefinition(JSON.parse(await readFile(path, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error("无法读取本地表单配置");
  }
}

async function writeDefinition(path: string, definition: FormDefinition) {
  const directory = dirname(path);
  const temporaryPath = resolve(directory, `${basename(path)}.${randomUUID()}.local`);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporaryPath, `${JSON.stringify(definition, null, 2)}\n`, { flag: "wx" });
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

function sendJson(res: ServerResponse, body: unknown, status = 200) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json;charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export function customFormLocalPlugin(): Plugin {
  return {
    name: "vite-plugin-custom-form-local",
    apply: "serve",
    configureServer(server) {
      const definitionPath = resolve(server.config.root, "local-data/custom-form.json");
      const endpoint = `${server.config.base}mock/customForm`;
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0];
        const definition = path === `${endpoint}/definition`;
        const curve = path === `${endpoint}/curve`;
        if (!definition && !curve) return next();

        try {
          if (definition && req.method === "GET") {
            return sendJson(res, { definition: await readDefinition(definitionPath) });
          }
          if (req.method !== "POST") {
            res.setHeader("Allow", definition ? "GET, POST" : "POST");
            throw new RequestError(405, "请求方式不受支持");
          }
          const body = await readJson(req);
          if (curve) return sendJson(res, querySampleCurves(body));
          await writeDefinition(definitionPath, validateDefinition(body));
          sendJson(res, { saved: true });
        } catch (error) {
          if (error instanceof RequestError) return sendJson(res, { message: error.message }, error.status);
          const message = req.method === "GET" ? "无法读取本地表单配置" : "无法写入本地表单配置";
          sendJson(res, { message }, 500);
        }
      });
    }
  };
}
