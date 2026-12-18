import DOMPurify from "dompurify";
import { DEFAULT_APPROVAL_NODE_LABELS, escapeHtml, reportColor, reportNumber } from "./experimentReportModel.js";

function renderApprovalNodesBlock(block, editing) {
  const title = escapeHtml(block.title ?? "");
  if (editing) {
    const caption = title ? `<div class="experiment-report-block-caption">${title}</div>` : "";
    const headers = DEFAULT_APPROVAL_NODE_LABELS.map(label => `<th colspan="2">${escapeHtml(label)}</th>`).join("");
    const subHeaders = DEFAULT_APPROVAL_NODE_LABELS.map(
      () => '<td class="experiment-report-approval-subhead">姓名</td><td class="experiment-report-approval-subhead">日期</td>'
    ).join("");
    return `<section class="experiment-report-approval-nodes">${caption}<table class="experiment-report-approval-table"><thead><tr>${headers}</tr></thead><tbody><tr>${subHeaders}</tr></tbody></table></section>`;
  }

  const rawNodes =
    Array.isArray(block.nodes) && block.nodes.length
      ? block.nodes
      : DEFAULT_APPROVAL_NODE_LABELS.map(label => ({ label, entries: [] }));
  const chunks = [];
  for (let index = 0; index < rawNodes.length; index += 4) chunks.push(rawNodes.slice(index, index + 4));

  const tables = chunks
    .map(chunk => {
      const headers = chunk.map(node => `<th colspan="2">${escapeHtml(String(node?.label ?? ""))}</th>`).join("");
      const subHeaders = chunk
        .map(
          () => '<th class="experiment-report-approval-subhead">姓名</th><th class="experiment-report-approval-subhead">日期</th>'
        )
        .join("");
      const rowCount = Math.max(1, ...chunk.map(node => (Array.isArray(node?.entries) ? node.entries.length : 0)));
      const rows = Array.from({ length: rowCount }, (_, rowIndex) => {
        const cells = chunk
          .map(node => {
            const entries = Array.isArray(node?.entries) ? node.entries : [];
            if (!entries.length) return rowIndex === 0 ? "<td>/</td><td>/</td>" : "<td></td><td></td>";
            const entry = entries[rowIndex];
            if (!entry) return "<td></td><td></td>";
            const name = escapeHtml(String(entry.name ?? "")) || "/";
            const date = escapeHtml(String(entry.date ?? "")) || "/";
            return `<td>${name}</td><td>${date}</td>`;
          })
          .join("");
        return `<tr>${cells}</tr>`;
      }).join("");
      return `<table class="experiment-report-approval-table"><thead><tr>${headers}</tr><tr>${subHeaders}</tr></thead><tbody>${rows}</tbody></table>`;
    })
    .join("");

  return `<section class="experiment-report-approval-nodes">${title ? `<h3 class="experiment-report-approval-title">${title}</h3>` : ""}${tables}</section>`;
}

function renderApprovalBlock(block, editing) {
  const height = reportNumber(block.height, 40, 600, 100);
  const approverLabel = escapeHtml(block.approverLabel || "批准人");
  const dateLabel = escapeHtml(block.dateLabel || "批准日期");
  const approver = editing ? "" : escapeHtml(String(block.approver ?? ""));
  const date = editing ? "" : escapeHtml(String(block.date ?? ""));
  const caption = editing && block.title ? `<div class="experiment-report-block-caption">${escapeHtml(block.title)}</div>` : "";
  return `<section class="experiment-report-approval">${caption}<table class="experiment-report-approval-box"><tbody><tr><td style="height:${height}px"><span class="experiment-report-approval-label">${approverLabel}：</span><span class="experiment-report-approval-value">${approver}</span></td><td style="height:${height}px"><span class="experiment-report-approval-label">${dateLabel}：</span><span class="experiment-report-approval-value">${date}</span></td></tr></tbody></table></section>`;
}

// 编辑器展示和 HTML 导出共用报告块结构，编辑模式可补充占位和样式优先级。
export function renderReportBlock(block, editing = false, content = "") {
  switch (block.kind) {
    case "cover": {
      const details = [
        ["单位", block.unit],
        ["报告人", block.author],
        ["时间", block.date]
      ].filter(([, value]) => value || editing);
      return `<section class="experiment-report-cover"><h1>${escapeHtml(block.title)}</h1><dl>${details
        .map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value || (editing ? "—" : ""))}</dd></div>`)
        .join("")}</dl></section>`;
    }
    case "heading":
    case "paragraph": {
      const priority = editing ? " !important" : "";
      const style = `font-size:${reportNumber(block.size, 10, 72, 16)}px${priority};color:${reportColor(block.color)}${priority};font-weight:${block.bold ? 700 : 400}${priority}`;
      const title = escapeHtml(block.title);
      if (block.kind === "heading") return `<h2 class="experiment-report-heading" style="${style}">${title}</h2>`;
      const text = escapeHtml(block.text).replace(/\r?\n/g, "<br>");
      return `<section class="experiment-report-paragraph" style="${style}">${title ? `<p>${title}</p>` : ""}<p>${text}</p></section>`;
    }
    case "page":
      return `<section class="experiment-report-page">${content}</section>`;
    case "divider":
      return '<hr class="experiment-report-divider">';
    case "form": {
      const html = DOMPurify.sanitize(block.html, { USE_PROFILES: { html: true } });
      return `<section class="experiment-report-form-snapshot"><h3>${escapeHtml(block.title)}</h3>${html}</section>`;
    }
    case "approvalNodes":
      return renderApprovalNodesBlock(block, editing);
    case "approval":
      return renderApprovalBlock(block, editing);
    case "frame": {
      const height = reportNumber(block.height, 60, 1200, 160);
      return `<section class="experiment-report-frame" style="min-height:${height}px">${content}</section>`;
    }
  }
}

export function renderReportDocument(body, elements, title) {
  const { header, footer, watermark, background } = elements;
  const paper = background.enabled ? reportColor(background.color, "#ffffff") : "#ffffff";
  const top = header.enabled ? 24 : 17;
  const bottom = footer.enabled ? 24 : 17;
  const marginText = (position, element) => {
    if (!element.enabled) return "";
    // 把页眉页脚文字编码为 CSS 字符转义，确保引号等字符能正常打印。
    const escaped = Array.from(element.text, char => `\\${char.codePointAt(0).toString(16)} `).join("");
    const size = reportNumber(element.size, 8, 48, 12);
    return `@${position}-${element.align} { content: "${escaped}"; color: #526174;
      font: ${size}px/1.3 "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; }
    `;
  };
  const watermarkStyle = `font-size:${reportNumber(watermark.size, 12, 120, 48)}px;opacity:${reportNumber(watermark.opacity, 0, 100, 15) / 100};transform:translate(-50%, -50%) rotate(${reportNumber(watermark.angle, -90, 90, -30)}deg)`;
  const watermarkText = watermark.enabled ? escapeHtml(watermark.text) : "";
  const screenMargin = (position, element) =>
    element.enabled && element.text
      ? `<div class="experiment-screen-decoration experiment-screen-${position}" style="font-size:${reportNumber(element.size, 8, 48, 12)}px;text-align:${element.align}">${escapeHtml(element.text)}</div>`
      : "";
  // 屏幕预览按编辑器中的页面显示。打印时由浏览器按纸张高度分页。
  const template = document.createElement("template");
  template.innerHTML = body;
  for (const page of template.content.children) {
    if (!page.matches(".experiment-report-cover, .experiment-report-page")) continue;
    page.insertAdjacentHTML("afterbegin", screenMargin("header", header));
    page.insertAdjacentHTML("beforeend", screenMargin("footer", footer));
    if (watermarkText) {
      page.insertAdjacentHTML(
        "beforeend",
        `<div class="experiment-screen-decoration experiment-report-watermark" style="${watermarkStyle}">${watermarkText}</div>`
      );
    }
  }

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; base-uri 'none'; form-action 'none'">
<title>${escapeHtml(title)}</title><style>
@page { size: A4; margin: ${top}mm 17mm ${bottom}mm; background: ${paper};
  ${marginText("top", header)}${marginText("bottom", footer)}
}
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: #1f2937; font: 14px/1.6 "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; overflow-wrap: anywhere; }
main { position: relative; }
p { margin: 0 0 10px; }
h1, h2, h3 { line-height: 1.35; break-after: avoid; }
img { max-width: 100%; height: auto; }
pre { white-space: pre-wrap; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th, td { border: 1px solid #c4ccd8; padding: 4px 6px; text-align: left; }
th { background: #eef2f7; }
.experiment-report-cover, .experiment-report-page { break-before: page; break-after: page; }
.experiment-report-cover { padding: 48mm 10mm 24mm; text-align: center; break-inside: avoid; }
.experiment-report-cover h1 { font-size: 34px; margin: 0 0 24mm; }
.experiment-report-cover dl { display: inline-block; text-align: left; margin: 0; }
.experiment-report-cover dl div { display: flex; gap: 12px; padding: 4px 0; }
.experiment-report-cover dt { min-width: 3em; color: #526174; }
.experiment-report-cover dd { margin: 0; }
.experiment-report-heading { margin: 16px 0 9px; }
.experiment-report-paragraph { margin-bottom: 14px; }
.experiment-report-page { display: flow-root; min-height: 1px; }
.experiment-report-divider { margin: 20px 0; border: 0; border-top: 1px solid #a9b6c8; }
.experiment-report-form-snapshot { margin: 12px 0; }
.experiment-report-uplot-image { display: block; margin: 10px 0; break-inside: avoid; }
.experiment-report-approval-nodes { margin: 12px 0; }
.experiment-report-approval-title { margin: 0 0 8px; font-size: 16px; font-weight: 700; }
.experiment-report-approval-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.experiment-report-approval-table + .experiment-report-approval-table { margin-top: -1px; }
.experiment-report-approval-table th, .experiment-report-approval-table td { text-align: center; vertical-align: middle; border: 1px solid #d9dfe8; padding: 8px 6px; }
.experiment-report-approval-table th { background: #f5f7fa; font-weight: 500; }
.experiment-report-approval-table th.experiment-report-approval-subhead { background: #ffffff; font-weight: 400; color: #374151; }
.experiment-report-approval { margin: 12px 0; break-inside: avoid; }
.experiment-report-approval + .experiment-report-approval { margin-top: -13px; }
.experiment-report-approval-box { width: 100%; border-collapse: collapse; table-layout: fixed; border: 1px solid #d9dfe8; }
.experiment-report-approval-box td { width: 50%; border: 0; padding: 12px 24px; vertical-align: middle; text-align: left; }
.experiment-report-approval-label { color: #1f2937; }
.experiment-report-approval-value { margin-left: 8px; white-space: pre-wrap; }
.experiment-report-frame { margin: 12px 0; padding: 14px 20px; border: 1px solid #d9dfe8; break-inside: avoid; }
.experiment-report-frame + .experiment-report-frame { margin-top: -13px; }
.experiment-report-frame > :last-child { margin-bottom: 0; }
.experiment-report-form-row { margin-bottom: 7px; }
.experiment-report-field-label { display: inline-block; min-width: 7em; padding-right: 9px; color: #46566b; }
.experiment-report-field-value { white-space: pre-wrap; overflow-wrap: anywhere; }
.experiment-report-watermark { position: fixed; top: 50%; left: 50%; max-width: 100%; pointer-events: none; color: #263752; font-weight: bold; white-space: pre-wrap; text-align: center; }
.experiment-screen-decoration { display: none; }
@media screen {
  body { background: #edf0f4; padding: 16px; }
  main { width: min(210mm, 100%); margin: 0 auto; }
  main > .experiment-report-cover, main > .experiment-report-page {
    position: relative; min-height: 297mm; padding: ${top}mm 17mm ${bottom}mm; margin-bottom: 16px;
    background: ${paper}; box-shadow: 0 1px 5px #1f293722;
  }
  main > .experiment-report-cover { padding-top: 48mm; }
  .experiment-screen-decoration { display: block; position: absolute; }
  .experiment-screen-header, .experiment-screen-footer { inset-inline: 17mm; color: #526174; }
  .experiment-screen-header { top: 7mm; }
  .experiment-screen-footer { bottom: 7mm; }
  .experiment-print-watermark { display: none; }
}
</style></head><body>
${watermarkText ? `<div class="experiment-print-watermark experiment-report-watermark" style="${watermarkStyle}">${watermarkText}</div>` : ""}
<main>${template.innerHTML}</main></body></html>`;
}

function safeAlign(value, fallback = "left") {
  return value === "left" || value === "center" || value === "right" ? value : fallback;
}

// 把 WangEditor 和 snapshotForm 产出的 HTML5 片段转为 Flying Saucer 可直接解析的严格 XHTML。
function toXhtmlFragment(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";

  // 给最后一个分页容器打标记，避免 page-break-after: always 在 PDF 末尾多出空白页。
  const pages = Array.from(root.children).filter(el => el.matches(".experiment-report-cover, .experiment-report-page"));
  pages.at(-1)?.classList.add("experiment-report-last-page");

  const serializer = new XMLSerializer();
  return Array.from(root.childNodes, node => serializer.serializeToString(node))
    .join("")
    .replace(/\sxmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, "")
    .replace(/&nbsp;/g, "&#160;")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

// 生成可直接交给 Java flying-saucer-pdf（ITextRenderer.setDocumentFromString）的严格 XHTML + CSS 2.1 文档。
export function renderFlyingSaucerDocument(body, elements, title, fontFamily = "Noto Sans SC") {
  const { header, footer, background } = elements;
  const paper = background.enabled ? reportColor(background.color, "#ffffff") : "#ffffff";
  const top = header.enabled ? 24 : 17;
  const bottom = footer.enabled ? 24 : 17;
  const xhtmlBody = toXhtmlFragment(body);

  const headerNode =
    header.enabled && header.text
      ? `<div class="experiment-fs-header" style="font-size:${reportNumber(header.size, 8, 48, 12)}px;text-align:${safeAlign(header.align, "left")};">${escapeHtml(header.text)}</div>`
      : "";
  const footerNode =
    footer.enabled && footer.text
      ? `<div class="experiment-fs-footer" style="font-size:${reportNumber(footer.size, 8, 48, 12)}px;text-align:${safeAlign(footer.align, "center")};">${escapeHtml(footer.text)}</div>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<title>${escapeHtml(title)}</title>
<style type="text/css">
/*<![CDATA[*/
@page {
  size: A4;
  margin: ${top}mm 17mm ${bottom}mm 17mm;
  background-color: ${paper};
  ${headerNode ? "@top-center { content: element(report-header); width: 100%; }" : ""}
  ${footerNode ? "@bottom-center { content: element(report-footer); width: 100%; }" : ""}
}
* { box-sizing: border-box; }
main, section { display: block; }
body {
  margin: 0;
  color: #1f2937;
  font-family: "${escapeHtml(fontFamily)}", sans-serif;
  font-size: 14px;
  line-height: 1.6;
  word-wrap: break-word;
  word-break: break-all;
}
.experiment-fs-header { position: running(report-header); width: 100%; color: #526174; }
.experiment-fs-footer { position: running(report-footer); width: 100%; color: #526174; }
p { margin: 0 0 10px 0; }
h1, h2, h3 { line-height: 1.35; page-break-after: avoid; }
img { max-width: 100%; height: auto; }
pre { white-space: pre-wrap; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; }
th, td { border: 1px solid #c4ccd8; padding: 4px 6px; text-align: left; word-wrap: break-word; }
th { background-color: #eef2f7; }
.experiment-report-cover, .experiment-report-page { page-break-after: always; }
.experiment-report-last-page { page-break-after: auto; }
.experiment-report-cover { padding: 48mm 10mm 24mm 10mm; text-align: center; page-break-inside: avoid; }
.experiment-report-cover h1 { font-size: 34px; margin: 0 0 24mm 0; }
.experiment-report-cover dl { display: table; margin: 0 auto; text-align: left; }
.experiment-report-cover dl div { display: table-row; }
.experiment-report-cover dt { display: table-cell; padding: 4px 12px 4px 0; min-width: 3em; color: #526174; }
.experiment-report-cover dd { display: table-cell; padding: 4px 0; margin: 0; }
.experiment-report-heading { margin: 16px 0 9px 0; }
.experiment-report-paragraph { margin-bottom: 14px; }
.experiment-report-divider { margin: 20px 0; border: 0; border-top: 1px solid #a9b6c8; }
.experiment-report-form-snapshot { margin: 12px 0; }
.experiment-report-uplot-image { display: block; margin: 10px 0; page-break-inside: avoid; }
.experiment-report-approval-nodes { margin: 12px 0; }
.experiment-report-approval-title { margin: 0 0 8px 0; font-size: 16px; font-weight: 700; }
.experiment-report-approval-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.experiment-report-approval-table th, .experiment-report-approval-table td { text-align: center; vertical-align: middle; border: 1px solid #d9dfe8; padding: 8px 6px; word-wrap: break-word; }
.experiment-report-approval-table th { background-color: #f5f7fa; font-weight: 500; }
.experiment-report-approval-table th.experiment-report-approval-subhead { background-color: #ffffff; font-weight: 400; color: #374151; }
.experiment-report-approval { margin: 12px 0; page-break-inside: avoid; }
.experiment-report-approval-box { width: 100%; border-collapse: collapse; table-layout: fixed; border: 1px solid #d9dfe8; }
.experiment-report-approval-box td { width: 50%; border: 0; padding: 12px 24px; vertical-align: middle; text-align: left; }
.experiment-report-approval-label { color: #1f2937; }
.experiment-report-approval-value { margin-left: 8px; white-space: pre-wrap; }
.experiment-report-frame { margin: 12px 0; padding: 14px 20px; border: 1px solid #d9dfe8; page-break-inside: avoid; }
.experiment-report-form-row { margin-bottom: 7px; }
.experiment-report-field-label { display: inline-block; min-width: 7em; padding-right: 9px; color: #46566b; }
.experiment-report-field-value { white-space: pre-wrap; word-wrap: break-word; }
/*]]>*/
</style>
</head>
<body>${headerNode}${footerNode}<main>${xhtmlBody}</main></body>
</html>`;
}
