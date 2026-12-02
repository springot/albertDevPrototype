import { escapeHtml, reportColor, reportNumber, type ReportBlock, type ReportElements } from "./model";

export function renderReportBlock(block: ReportBlock, editing = false, content = ""): string {
  switch (block.kind) {
    case "cover": {
      const details = [
        ["单位", block.unit],
        ["报告人", block.author],
        ["时间", block.date]
      ].filter(([, value]) => value || editing);
      return `<section class="report-cover"><h1>${escapeHtml(block.title)}</h1><dl>${details
        .map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value || (editing ? "—" : ""))}</dd></div>`)
        .join("")}</dl></section>`;
    }
    case "heading":
    case "paragraph": {
      const priority = editing ? " !important" : "";
      const style = `font-size:${reportNumber(block.size, 10, 72, 16)}px${priority};color:${reportColor(block.color)}${priority};font-weight:${block.bold ? 700 : 400}${priority}`;
      const title = escapeHtml(block.title);
      if (block.kind === "heading") return `<h2 class="report-heading" style="${style}">${title}</h2>`;
      const text = escapeHtml(block.text).replace(/\r?\n/g, "<br>");
      return `<section class="report-paragraph" style="${style}">${title ? `<p>${title}</p>` : ""}<p>${text}</p></section>`;
    }
    case "page":
      return `<section class="report-page">${content}</section>`;
    case "divider":
      return '<hr class="report-divider">';
    case "form":
      return `<section class="report-form-snapshot"><h3>${escapeHtml(block.title)}</h3>${block.html}</section>`;
  }
}

export function renderReportDocument(body: string, elements: ReportElements) {
  const { header, footer, watermark, background } = elements;
  const paper = background.enabled ? reportColor(background.color, "#ffffff") : "#ffffff";
  const top = header.enabled ? 24 : 17;
  const bottom = footer.enabled ? 24 : 17;
  const marginText = (position: "top" | "bottom", element: ReportElements["header"]) => {
    if (!element.enabled) return "";
    const escaped = Array.from(element.text, char => `\\${char.codePointAt(0)!.toString(16)} `).join("");
    const size = reportNumber(element.size, 8, 48, 12);
    return `@${position}-${element.align} { content: "${escaped}"; color: #526174;
      font: ${size}px/1.3 "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; }
    `;
  };
  const watermarkStyle = `font-size:${reportNumber(watermark.size, 12, 120, 48)}px;opacity:${reportNumber(watermark.opacity, 0, 100, 15) / 100};transform:translate(-50%, -50%) rotate(${reportNumber(watermark.angle, -90, 90, -30)}deg)`;

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>报告</title><style>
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
.report-cover, .report-page { break-before: page; break-after: page; }
.report-cover { padding: 48mm 10mm 24mm; text-align: center; break-inside: avoid; }
.report-cover h1 { font-size: 34px; margin: 0 0 24mm; }
.report-cover dl { display: inline-block; text-align: left; margin: 0; }
.report-cover dl div { display: flex; gap: 12px; padding: 4px 0; }
.report-cover dt { min-width: 3em; color: #526174; }
.report-cover dd { margin: 0; }
.report-heading { margin: 16px 0 9px; }
.report-paragraph { margin-bottom: 14px; }
.report-page { display: flow-root; min-height: 1px; }
.report-divider { margin: 20px 0; border: 0; border-top: 1px solid #a9b6c8; }
.report-form-snapshot { margin: 12px 0; }
.report-uplot-image { display: block; margin: 10px 0; break-inside: avoid; }
.report-form-row { margin-bottom: 7px; }
.report-field-label { display: inline-block; min-width: 7em; padding-right: 9px; color: #46566b; }
.report-field-value { white-space: pre-wrap; overflow-wrap: anywhere; }
.report-watermark { position: fixed; top: 50%; left: 50%; max-width: 100%; pointer-events: none; color: #263752; font-weight: bold; white-space: pre-wrap; text-align: center; }
</style></head><body>
${watermark.enabled && watermark.text ? `<div class="report-watermark" style="${watermarkStyle}">${escapeHtml(watermark.text)}</div>` : ""}
<main>${body}</main></body></html>`;
}
