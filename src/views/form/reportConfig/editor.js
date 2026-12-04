import { Boot, createEditor, SlateElement, SlateNode, SlateText, SlateTransforms } from "@wangeditor/editor";
import { h } from "snabbdom";
import { renderReportBlock } from "./document.js";
import { REPORT_BLOCK_NAMES } from "./model.js";

const nodeType = "report-block";

export function isReportNode(node) {
  return SlateElement.isElement(node) && node.type === nodeType;
}

export function isReportPage(node) {
  return isReportNode(node) && node.block.kind === "page";
}

function emptyParagraph() {
  return { type: "paragraph", children: [{ text: "" }] };
}

export function isEmptyParagraph(node) {
  return (
    SlateElement.isElement(node) &&
    "type" in node &&
    node.type === "paragraph" &&
    node.children.every(child => SlateText.isText(child) && !child.text)
  );
}

export function withoutTrailingEmptyParagraph(html) {
  return html.replace(/<p(?:\s[^>]*)?>(?:<br\s*\/?>)?<\/p>$/, "");
}

export function createReportNode(kind, form) {
  const id = `report-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const style = { size: 24, color: "#1f2937", bold: true };
  const blocks = {
    cover: { id, kind: "cover", title: "报告名称", unit: "", author: "", date: "" },
    heading: { id, kind: "heading", title: "章节标题", ...style },
    paragraph: { id, kind: "paragraph", title: "", text: "在右侧填写正文内容", ...style, size: 16, bold: false },
    page: { id, kind: "page" },
    divider: { id, kind: "divider" },
    form: { id, kind: "form", title: form?.title ?? "自定义表单", html: form?.html ?? "" }
  };
  return { type: nodeType, block: blocks[kind], children: kind === "page" ? [emptyParagraph()] : [{ text: "" }] };
}

export function restoreReportPages(content) {
  const result = [];
  let body;
  for (const node of content) {
    if (isReportNode(node) && node.block.kind === "cover") {
      result.push(node);
      body = undefined;
    } else if (isReportPage(node)) {
      // Earlier drafts stored blank pages as void nodes with a text child.
      const children = node.children.filter(SlateElement.isElement);
      result.push({ ...node, children: children.length ? children : [emptyParagraph()] });
      body = undefined;
    } else if (node !== content.at(-1) || !isEmptyParagraph(node)) {
      if (!body) {
        body = createReportNode("page");
        body.children = [];
        result.push(body);
      }
      body.children.push(node);
    }
  }
  return result;
}

export function getReportBody(editor) {
  if (!editor || (editor.isEmpty() && !editor.children.some(isReportNode))) return "";
  const body = editor.getHtml();
  return isEmptyParagraph(editor.children.at(-1)) ? withoutTrailingEmptyParagraph(body) : body;
}

export async function renderRecordBody(report, captureForm) {
  const content = restoreReportPages(report.content);
  const forms = Array.from(SlateNode.elements({ children: content }), ([node]) => node).filter(
    node => isReportNode(node) && node.block.kind === "form"
  );
  if (!forms.length) throw new Error("请先在报告配置中加入自定义表单组件并保存");

  const { html } = await captureForm();
  for (const node of forms) node.block = { ...node.block, html };
  return getReportBody(createEditor({ content }));
}

if (!import.meta.hot?.data.reportBlockRegistered) {
  Boot.registerModule({
    editorPlugin(editor) {
      const { isVoid, normalizeNode } = editor;
      editor.isVoid = element => (isReportNode(element) && !isReportPage(element)) || isVoid(element);
      if (!editor.getConfig().EXTEND_CONF?.reportPages) return editor;
      editor.normalizeNode = entry => {
        const [node, path] = entry;
        if (isReportPage(node)) {
          const last = node.children.at(-1);
          if (!last || isReportNode(last) || SlateText.isText(last)) {
            SlateTransforms.insertNodes(editor, emptyParagraph(), { at: [...path, node.children.length] });
            if (SlateText.isText(last)) {
              SlateTransforms.removeNodes(editor, { at: [...path, node.children.length - 1] });
            }
            return;
          }
        }
        if (path.length === 0) {
          const hasPage = editor.children.some(isReportPage);
          const index = editor.children.findIndex(
            child => !isReportNode(child) || (child.block.kind !== "page" && child.block.kind !== "cover")
          );
          if (index !== -1) {
            if (!isEmptyParagraph(editor.children[index])) {
              SlateTransforms.wrapNodes(editor, createReportNode("page"), { at: [index] });
              return;
            }
            if (hasPage) {
              SlateTransforms.removeNodes(editor, { at: [index] });
              return;
            }
          } else if (!hasPage) {
            SlateTransforms.insertNodes(editor, emptyParagraph(), { at: [editor.children.length] });
            return;
          }
        }
        normalizeNode(entry);
      };
      return editor;
    },
    renderElems: [
      {
        type: nodeType,
        renderElem({ block }, children) {
          if (block.kind === "page") {
            return h(
              "section.report-page",
              { attrs: { "data-report-page": block.id, "data-report-block": block.id, "aria-label": REPORT_BLOCK_NAMES.page } },
              children ?? []
            );
          }
          return h("div.report-block", {
            attrs: { "data-report-block": block.id, "aria-label": REPORT_BLOCK_NAMES[block.kind] },
            props: { contentEditable: false, innerHTML: renderReportBlock(block, true) }
          });
        }
      }
    ],
    elemsToHtml: [
      {
        type: nodeType,
        elemToHtml(node, childrenHtml) {
          const content = isEmptyParagraph(node.children.at(-1)) ? withoutTrailingEmptyParagraph(childrenHtml) : childrenHtml;
          return renderReportBlock(node.block, false, content);
        }
      }
    ]
  });
  if (import.meta.hot) import.meta.hot.data.reportBlockRegistered = true;
}
