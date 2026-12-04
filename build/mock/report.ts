import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import sanitizeHtml from "sanitize-html";
import type { Plugin } from "vite";
import { renderReportDocument } from "../../src/views/form/reportConfig/document.js";
import { createReportElements, REPORT_BLOCK_NAMES, reportColor, reportNumber } from "../../src/views/form/reportConfig/model.js";
import { readJson, RequestError, sendJson } from "./localRequest";

type ReportElements = ReturnType<typeof cleanElements>;
type SavedReport = { content: unknown[]; elements: ReportElements };

const runBrowser = promisify(execFile);
const fileNamePattern = /^report-\d+-[0-9a-f-]{36}\.pdf$/;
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
    if (node.type === "report-block") {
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
        color: reportColor(text(block.color)),
        size: number(block.size, 10, 72, 16),
        bold: block.bold === true
      };
      if (kind === "form") safeBlock.html = cleanHtml(text(block.html));
      const children = kind === "page" && Array.isArray(node.children) ? cleanContent(node.children, depth + 1) : [{ text: "" }];
      return { type: "report-block", block: safeBlock, children };
    }
    if (typeof node.text === "string") return node;
    if (typeof node.type !== "string" || !Array.isArray(node.children)) throw new RequestError(400, "富文本节点格式不正确");
    const sanitized: Record<string, unknown> = { ...node, children: cleanContent(node.children, depth + 1) };
    if (typeof node.src === "string" && !imagePattern.test(node.src)) sanitized.src = "";
    return sanitized;
  });
}

async function findBrowser() {
  const programFiles = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(
    (value): value is string => !!value
  );
  const candidates = [
    process.env.REPORT_BROWSER_PATH,
    ...programFiles.flatMap(base => [
      join(base, "Google/Chrome/Application/chrome.exe"),
      join(base, "Microsoft/Edge/Application/msedge.exe")
    ]),
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ];
  for (const candidate of candidates) {
    if (
      candidate &&
      (await access(candidate).then(
        () => true,
        () => false
      ))
    )
      return candidate;
  }
  throw new RequestError(503, "生成 PDF 需要 Chrome 或 Edge，也可通过 REPORT_BROWSER_PATH 指定浏览器路径");
}

async function createPdf(body: string, elements: ReportElements) {
  const browser = await findBrowser();
  // 每次预览使用独立的打印文件和浏览器配置目录，生成完成后统一清理。
  const directory = await mkdtemp(join(tmpdir(), "geeker-report-"));
  const html = join(directory, "report.html");
  const pdf = join(directory, "report.pdf");
  try {
    await writeFile(html, renderReportDocument(body, elements));
    await runBrowser(
      browser,
      [
        "--headless",
        "--no-first-run",
        "--disable-background-networking",
        "--no-pdf-header-footer",
        `--user-data-dir=${join(directory, "browser")}`,
        `--print-to-pdf=${pdf}`,
        pathToFileURL(html).href
      ],
      { windowsHide: true, timeout: 45000 }
    );
    const output = await readFile(pdf);
    if (output.subarray(0, 5).toString() !== "%PDF-" || !output.subarray(-1024).includes("%%EOF")) {
      throw new Error("浏览器生成的文件不是有效的 PDF");
    }
    return output;
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => undefined);
  }
}

function sendPdf(res: ServerResponse, pdf: Buffer, fileName?: string) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Length", pdf.length);
  res.setHeader("Cache-Control", "no-store");
  if (fileName) res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.end(pdf);
}

async function readDraft(path: string): Promise<SavedReport | null> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function saveDraft(directory: string, draft: SavedReport) {
  await mkdir(directory, { recursive: true });
  const tempDraft = join(directory, `${randomUUID()}.local`);
  try {
    // 写完模板 JSON 后再替换草稿，读取方只会看到完整文件。
    await writeFile(tempDraft, `${JSON.stringify(draft, null, 2)}\n`, { flag: "wx" });
    await rename(tempDraft, join(directory, "report.json"));
  } finally {
    await rm(tempDraft, { force: true });
  }
}

export function reportLocalPlugin(): Plugin {
  return {
    name: "vite-plugin-report-local",
    apply: "serve",
    configureServer(server) {
      const directory = resolve(server.config.root, "local-data/reports");
      const prefix = `${server.config.base}mock/report/`;
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (!url.pathname.startsWith(prefix)) return next();
        const resource = url.pathname.slice(prefix.length);

        try {
          if (req.method === "GET" && resource === "draft") {
            return sendJson(res, { report: await readDraft(join(directory, "report.json")) });
          }
          if (req.method === "GET" && resource === "file") {
            const fileName = url.searchParams.get("name") ?? "";
            if (!fileNamePattern.test(fileName)) throw new RequestError(404, "报告文件不存在");
            return sendPdf(res, await readFile(join(directory, fileName)), fileName);
          }
          if (req.method !== "POST" || (resource !== "preview" && resource !== "save")) {
            throw new RequestError(405, "请求方式不受支持");
          }
          const value = await readJson(req, 8);
          if (!isRecord(value) || !isRecord(value.elements)) throw new RequestError(400, "报告配置格式不正确");
          const elements = cleanElements(value.elements);
          if (resource === "preview") {
            // 预览接收渲染好的 HTML，生成 PDF 后直接返回给页面。
            if (typeof value.body !== "string") throw new RequestError(400, "报告内容格式不正确");
            const body = cleanHtml(value.body.trim());
            if (!body) throw new RequestError(400, "请先添加报告内容");
            return sendPdf(res, await createPdf(body, elements));
          }

          // 保存的是可回显的节点和报告元素配置，供编辑页加载及按记录预览。
          const { content } = value;
          if (!Array.isArray(content)) throw new RequestError(400, "报告配置格式不正确");
          if (!content.length) throw new RequestError(400, "请先添加报告内容");
          await saveDraft(directory, { content: cleanContent(content), elements });
          sendJson(res, { saved: true });
        } catch (error) {
          if (error instanceof RequestError) return sendJson(res, { message: error.message }, error.status);
          if ((error as NodeJS.ErrnoException).code === "ENOENT" && resource === "file") {
            return sendJson(res, { message: "报告文件不存在" }, 404);
          }
          server.config.logger.error(error instanceof Error ? error.message : String(error));
          const message =
            resource === "save"
              ? "保存报告配置失败"
              : resource === "preview"
                ? "生成 PDF 失败，请检查本机浏览器是否可用"
                : "读取本地报告失败";
          sendJson(res, { message }, 500);
        }
      });
    }
  };
}
