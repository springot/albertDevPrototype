import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";
import sanitizeHtml from "sanitize-html";
import type {
  FormDefinition,
  FormRecordInput,
  FormRecordSummary,
  SavedFormRecord
} from "../../packages/experiment-report/src/form/experimentFormModel";
import {
  createReportElements,
  REPORT_BLOCK_NAMES,
  reportColor,
  reportNumber
} from "../../packages/experiment-report/src/report/experimentReportModel.js";
import { readJson, RequestError, sendJson } from "./localRequest";

const recordIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

const imagePattern = /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const asRecord = (value: unknown) => (isRecord(value) ? value : {});
const text = (value: unknown) => (typeof value === "string" ? value : "");
const number = (value: unknown, min: number, max: number, fallback: number) =>
  reportNumber(typeof value === "number" ? value : NaN, min, max, fallback);

// 统一清理预览正文和表单快照，只保留允许的结构、样式和内嵌图片。
function cleanHtml(html: string) {
  const measure = /^(?:0|\d+(?:\.\d+)?(?:px|pt|em|rem|%))$/;
  const color = /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?)\([0-9.,%\s]+\)|[a-z]{3,24})$/i;
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "del", "ins", "sub", "sup"],
    allowedAttributes: {
      "*": ["class", "style"],
      a: ["href", "title"],
      img: ["src", "alt", "title", "width", "height"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan", "scope"]
    },
    allowedSchemesByTag: { img: ["data"], a: ["http", "https", "mailto"] },
    allowProtocolRelative: false,
    allowedStyles: {
      "*": {
        color: [color],
        "background-color": [color],
        "font-size": [measure],
        "font-weight": [/^(?:[1-9]00|normal|bold|bolder|lighter)$/],
        "font-style": [/^(?:normal|italic|oblique)$/],
        "font-family": [/^[\w\s,\-"'\u3400-\u9fff]+$/],
        "text-align": [/^(?:left|center|right|justify)$/],
        "text-decoration": [/^(?:underline|line-through|none)$/],
        "line-height": [measure, /^\d+(?:\.\d+)?$/],
        "text-indent": [measure],
        width: [measure],
        height: [measure]
      }
    },
    exclusiveFilter(frame: { tag: string; attribs: Record<string, string> }) {
      return frame.tag === "img" && !imagePattern.test(frame.attribs.src ?? "");
    }
  });
}

function cleanElements(value: unknown) {
  const defaults = createReportElements();
  const input = asRecord(value);
  const cleanMargin = (source: unknown, fallback: { size: number; align: "left" | "center" | "right" }) => {
    const entry = asRecord(source);
    const align = entry.align;
    return {
      enabled: entry.enabled === true,
      text: text(entry.text),
      size: number(entry.size, 8, 48, fallback.size),
      align: align === "left" || align === "center" || align === "right" ? align : fallback.align
    };
  };
  const watermark = asRecord(input.watermark);
  const background = asRecord(input.background);
  return {
    header: cleanMargin(input.header, defaults.header),
    footer: cleanMargin(input.footer, defaults.footer),
    watermark: {
      enabled: watermark.enabled === true,
      text: text(watermark.text),
      size: number(watermark.size, 12, 120, defaults.watermark.size),
      opacity: number(watermark.opacity, 0, 100, defaults.watermark.opacity),
      angle: number(watermark.angle, -90, 90, defaults.watermark.angle)
    },
    background: { enabled: background.enabled === true, color: reportColor(text(background.color), defaults.background.color) }
  };
}

// 递归校验 Slate 节点，保留后续恢复编辑所需的报告块属性和页内层级。
function cleanContent(content: unknown[], depth = 0): unknown[] {
  if (depth > 50) throw new RequestError(400, "报告内容嵌套过深");
  return content.map(node => {
    if (!isRecord(node)) throw new RequestError(400, "报告内容格式不正确");
    if (node.type === "experiment-report-block") {
      const block = asRecord(node.block);
      const kind = text(block.kind);
      if (!Object.hasOwn(REPORT_BLOCK_NAMES, kind) || !text(block.id)) throw new RequestError(400, "报告组件格式不正确");
      const safeBlock: Record<string, unknown> = {
        ...block,
        kind,
        id: text(block.id),
        title: text(block.title),
        unit: text(block.unit),
        author: text(block.author),
        date: text(block.date),
        text: text(block.text),
        tip: text(block.tip),
        approverLabel: text(block.approverLabel),
        dateLabel: text(block.dateLabel),
        height: number(block.height, 40, 1200, kind === "approval" ? 100 : 160),
        color: reportColor(text(block.color)),
        size: number(block.size, 10, 72, 16),
        bold: block.bold === true
      };
      if (kind === "form") safeBlock.html = cleanHtml(text(block.html));
      const isContainer = kind === "page" || kind === "frame";
      const children = isContainer && Array.isArray(node.children) ? cleanContent(node.children, depth + 1) : [{ text: "" }];
      return { type: "experiment-report-block", block: safeBlock, children };
    }
    if (typeof node.text === "string") return node;
    if (typeof node.type !== "string" || !Array.isArray(node.children)) throw new RequestError(400, "富文本节点格式不正确");
    const sanitized: Record<string, unknown> = { ...node, children: cleanContent(node.children, depth + 1) };
    if (typeof node.src === "string" && !imagePattern.test(node.src)) sanitized.src = "";
    return sanitized;
  });
}

function readDefinition(value: unknown): FormDefinition {
  if (!isRecord(value) || !Array.isArray(value.rules) || !isRecord(value.options)) {
    throw new RequestError(400, "实验表单配置格式不正确");
  }
  return { rules: value.rules, options: value.options };
}

function readRecordInput(value: unknown): FormRecordInput {
  const entry = asRecord(value);
  const name = text(entry.name).trim();
  const code = text(entry.code).trim();
  if (!name || !code) throw new RequestError(400, "请填写表单名称和表单编码");
  if (typeof entry.revision !== "string" || !isRecord(entry.values)) {
    throw new RequestError(400, "实验表单填写数据格式不正确");
  }
  return { name, code, revision: entry.revision, values: entry.values };
}

function revisionOf(definition: FormDefinition) {
  const canonical = JSON.stringify(definition, (_key, value) =>
    isRecord(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map(key => [key, value[key]])
        )
      : value
  );
  return createHash("sha256").update(canonical).digest("hex");
}

async function readFileJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeFileJson(path: string, data: unknown) {
  const directory = dirname(path);
  const temporary = join(directory, `${randomUUID()}.local`);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, { flag: "wx" });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

function summarize({ id, name, code, savedAt }: SavedFormRecord): FormRecordSummary {
  return { id, name, code, savedAt };
}

async function listRecords(directory: string) {
  const files = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const records: FormRecordSummary[] = [];
  for (const file of files) {
    if (!file.endsWith(".json") || !recordIdPattern.test(file.slice(0, -5))) continue;
    const record = await readFileJson<SavedFormRecord>(join(directory, file));
    if (record) records.push(summarize(record));
  }
  return records.sort((left, right) => right.savedAt.localeCompare(left.savedAt));
}

export function experimentReportLocalPlugin(): Plugin {
  return {
    name: "vite-plugin-experiment-report-local",
    apply: "serve",
    configureServer(server) {
      const root = join(server.config.root, "local-data/experiment-report");
      const definitionPath = join(root, "experiment-form.json");
      const reportPath = join(root, "experiment-template.json");
      const recordsDirectory = join(root, "records");
      const prefix = `${server.config.base}mock/experimentReport/`;
      let pendingWrite = Promise.resolve();

      // 读版本和保存记录在同一个写入队列里执行，避免与配置更新交叉。
      function queueWrite<T>(action: () => Promise<T>) {
        const next = pendingWrite.then(action);
        pendingWrite = next.then(
          () => undefined,
          () => undefined
        );
        return next;
      }

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (!url.pathname.startsWith(prefix)) return next();
        const resource = url.pathname.slice(prefix.length);
        try {
          if (req.method === "GET") {
            if (resource === "definition") {
              const definition = await readFileJson<FormDefinition>(definitionPath);
              return sendJson(res, { form: definition && { definition, revision: revisionOf(definition) } });
            }
            if (resource === "records") return sendJson(res, { records: await listRecords(recordsDirectory) });
            if (resource === "record") {
              const id = url.searchParams.get("id") ?? "";
              const record =
                recordIdPattern.test(id) && (await readFileJson<SavedFormRecord>(join(recordsDirectory, `${id}.json`)));
              if (!record) throw new RequestError(404, "实验表单记录不存在");
              return sendJson(res, { record });
            }
            if (resource === "draft") return sendJson(res, { report: await readFileJson(reportPath) });
            if (resource === "approval") {
              const id = url.searchParams.get("id") ?? "";
              if (id && !recordIdPattern.test(id)) throw new RequestError(400, "实验表单记录参数不正确");
              return sendJson(res, {
                approvalNodes: [
                  {
                    label: "编写",
                    entries: [
                      { name: "王肖", date: "2026-11-12 12:00:02" },
                      { name: "赵六", date: "2026-11-12 14:15:30" }
                    ]
                  },
                  { label: "校核", entries: [{ name: "张三", date: "2026-11-12 12:00:02" }] },
                  { label: "审定", entries: [{ name: "李四", date: "2026-11-12 12:00:02" }] },
                  { label: "会签", entries: [] },
                  { label: "复核", entries: [{ name: "周七", date: "2026-11-13 09:30:00" }] },
                  { label: "批准", entries: [{ name: "王五", date: "2026-12-01 13:42:56" }] }
                ],
                approvals: [
                  { approver: "李四", date: "2026-12-01 12:22:01" },
                  { approver: "王五", date: "2026-12-01 13:42:56" }
                ]
              });
            }
          }
          if (req.method !== "POST" || !["definition", "records", "draft"].includes(resource)) {
            throw new RequestError(405, "实验报告接口不支持此请求");
          }
          const input = await readJson(req, 8);
          if (resource === "definition") {
            const definition = readDefinition(input);
            await queueWrite(() => writeFileJson(definitionPath, definition));
            return sendJson(res, { saved: true });
          }
          if (resource === "draft") {
            const draft = asRecord(input);
            if (!Array.isArray(draft.content) || !draft.content.length || !isRecord(draft.elements)) {
              throw new RequestError(400, "实验报告配置格式不正确");
            }
            const report = { content: cleanContent(draft.content), elements: cleanElements(draft.elements) };
            await queueWrite(() => writeFileJson(reportPath, report));
            return sendJson(res, { saved: true });
          }

          const entry = readRecordInput(input);
          const record = await queueWrite(async () => {
            const definition = await readFileJson<FormDefinition>(definitionPath);
            if (!definition?.rules.length || revisionOf(definition) !== entry.revision) {
              throw new RequestError(409, "实验表单配置已变更，请重新打开新增表单记录");
            }
            const record = { ...entry, id: randomUUID(), savedAt: new Date().toISOString(), definition };
            await writeFileJson(join(recordsDirectory, `${record.id}.json`), record);
            return record;
          });
          sendJson(res, { record: summarize(record) }, 201);
        } catch (error) {
          if (error instanceof RequestError) return sendJson(res, { message: error.message }, error.status);
          server.config.logger.error(error instanceof Error ? error.message : String(error));
          sendJson(res, { message: "无法读写本地实验报告数据" }, 500);
        }
      });
    }
  };
}
