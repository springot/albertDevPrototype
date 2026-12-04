import { escapeHtml } from "./model.js";

// 保留报告可复用的文本和表格结构，交互控件的值由下面的分支转成静态内容。
const structuralTags = new Set([
  "div",
  "span",
  "section",
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "table",
  "caption",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "hr",
  "blockquote",
  "pre",
  "code"
]);

function valueText(value) {
  return `<span class="report-field-value">${escapeHtml(value || "—")}</span>`;
}

export function snapshotForm(root, curves) {
  function render(node) {
    if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent ?? "");
    if (!(node instanceof HTMLElement) || node.hidden || node.style.display === "none") return "";
    if (node.matches("script, style, iframe, template, colgroup, button:not(.ant-switch), .ant-select-selection-search"))
      return "";
    if (node.matches(".ant-form-item-extra, .ant-form-item-explain, [aria-hidden='true']")) return "";

    // 用已经生成的 PNG 替换整块曲线组件，查询控件不会进入报告。
    if (node.hasAttribute("data-report-uplot")) {
      const image = curves.get(node);
      return image
        ? `<img class="report-uplot-image" alt="${escapeHtml(image.alt)}" src="${image.src}">`
        : valueText("未查询到曲线数据");
    }

    if (node instanceof HTMLInputElement) {
      if (node.type === "hidden") return "";
      if (node.type === "checkbox" || node.type === "radio") return valueText(node.checked ? "☑" : "☐");
      if (node.type === "password") return valueText("•".repeat(Math.min(node.value.length, 32)));
      return valueText(node.value);
    }
    if (node instanceof HTMLTextAreaElement) return valueText(node.value);
    if (node instanceof HTMLSelectElement) return valueText(Array.from(node.selectedOptions, item => item.text).join("、"));
    if (node.matches(".ant-switch")) return valueText(node.getAttribute("aria-checked") === "true" ? "是" : "否");
    if (node instanceof HTMLCanvasElement && node.width && node.height) {
      try {
        return `<img alt="表单图表" src="${node.toDataURL()}">`;
      } catch {
        return "";
      }
    }
    if (node instanceof HTMLImageElement) {
      const src = node.getAttribute("src") ?? "";
      return /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(src)
        ? `<img alt="${escapeHtml(node.alt)}" src="${src}">`
        : escapeHtml(node.alt);
    }

    if (node.matches(".ant-form-item-label")) {
      return `<span class="report-field-label">${escapeHtml(node.textContent?.trim() ?? "")}</span>`;
    }
    const children = Array.from(node.childNodes, render).join("");
    const tag = node.tagName.toLowerCase();
    // 移除未列入名单的外层标签，仍保留已转换的子内容。
    if (!structuralTags.has(tag)) return children;
    if (tag === "br" || tag === "hr") return `<${tag}>`;
    const className = node.matches(".ant-form-item") ? ' class="report-form-row"' : "";
    const sizing = node instanceof HTMLTableCellElement ? ` colspan="${node.colSpan}" rowspan="${node.rowSpan}"` : "";
    return `<${tag}${className}${sizing}>${children}</${tag}>`;
  }

  return Array.from(root.childNodes, render).join("");
}
