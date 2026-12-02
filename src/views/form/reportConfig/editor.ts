import { Boot, SlateElement, SlateText, SlateTransforms, type IDomEditor, type SlateDescendant } from "@wangeditor/editor";
import { h } from "snabbdom";
import { renderReportBlock } from "./document";
import { REPORT_BLOCK_NAMES, type BlockKind, type ReportBlock } from "./model";

const nodeType = "report-block";
export type ReportNode = SlateElement & { type: typeof nodeType; block: ReportBlock };
type ReportPageNode = ReportNode & { block: ReportBlock & { kind: "page" } };

export function isReportNode(node: unknown): node is ReportNode {
  return SlateElement.isElement(node) && (node as ReportNode).type === nodeType;
}

export function isReportPage(node: unknown): node is ReportPageNode {
  return isReportNode(node) && node.block.kind === "page";
}

function emptyParagraph(): SlateDescendant {
  return { type: "paragraph", children: [{ text: "" }] } as SlateDescendant;
}

export function isEmptyParagraph(node: SlateDescendant | undefined) {
  return (
    SlateElement.isElement(node) &&
    "type" in node &&
    node.type === "paragraph" &&
    node.children.every(child => SlateText.isText(child) && !child.text)
  );
}

export function withoutTrailingEmptyParagraph(html: string) {
  return html.replace(/<p(?:\s[^>]*)?>(?:<br\s*\/?>)?<\/p>$/, "");
}

export function createReportNode(kind: BlockKind, form?: { title: string; html: string }): ReportNode {
  const id = `report-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const style = { size: 24, color: "#1f2937", bold: true };
  const blocks: Record<BlockKind, ReportBlock> = {
    cover: { id, kind: "cover", title: "报告名称", unit: "", author: "", date: "" },
    heading: { id, kind: "heading", title: "章节标题", ...style },
    paragraph: { id, kind: "paragraph", title: "", text: "在右侧填写正文内容", ...style, size: 16, bold: false },
    page: { id, kind: "page" },
    divider: { id, kind: "divider" },
    form: { id, kind: "form", title: form?.title ?? "自定义表单", html: form?.html ?? "" }
  };
  return { type: nodeType, block: blocks[kind], children: kind === "page" ? [emptyParagraph()] : [{ text: "" }] } as ReportNode;
}

export function restoreReportPages(content: SlateDescendant[]) {
  const result: SlateDescendant[] = [];
  let body: ReportNode | undefined;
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

if (!import.meta.hot?.data.reportBlockRegistered) {
  Boot.registerModule({
    editorPlugin<T extends IDomEditor>(editor: T) {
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
        renderElem(element, children) {
          const { block } = element as ReportNode;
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
        elemToHtml(element, childrenHtml) {
          const node = element as ReportNode;
          const content = isEmptyParagraph(node.children.at(-1)) ? withoutTrailingEmptyParagraph(childrenHtml) : childrenHtml;
          return renderReportBlock(node.block, false, content);
        }
      }
    ]
  });
  if (import.meta.hot) import.meta.hot.data.reportBlockRegistered = true;
}
