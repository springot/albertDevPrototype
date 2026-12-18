import { Boot, createEditor, SlateElement, SlateNode, SlateText, SlateTransforms } from "@wangeditor/editor";
import { h } from "snabbdom";
import { renderReportBlock } from "./experimentPrintDocument.js";
import { REPORT_BLOCK_NAMES, reportNumber } from "./experimentReportModel.js";

const nodeType = "experiment-report-block";

export function isReportNode(node) {
  return SlateElement.isElement(node) && node.type === nodeType;
}

function isReportBlock(node, kind) {
  return isReportNode(node) && node.block.kind === kind;
}

export function isReportPage(node) {
  return isReportBlock(node, "page");
}

export function isReportFrame(node) {
  return isReportBlock(node, "frame");
}

export function isReportContainer(node) {
  return isReportPage(node) || isReportFrame(node);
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

function stripTrailingPlaceholder(html, children) {
  return isEmptyParagraph(children.at(-1)) ? withoutTrailingEmptyParagraph(html) : html;
}

export function createReportNode(kind, form) {
  const id = `experiment-report-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const style = { size: 24, color: "#1f2937", bold: true };
  const blocks = {
    cover: { id, kind: "cover", title: "报告名称", unit: "", author: "", date: "" },
    heading: { id, kind: "heading", title: "章节标题", ...style },
    paragraph: { id, kind: "paragraph", title: "", text: "在右侧填写正文内容", ...style, size: 16, bold: false },
    page: { id, kind: "page" },
    divider: { id, kind: "divider" },
    form: { id, kind: "form", title: form?.title ?? "自定义表单", html: form?.html ?? "" },
    approvalNodes: { id, kind: "approvalNodes", title: "审批节点", tip: "" },
    approval: { id, kind: "approval", title: "报告批准", approverLabel: "批准人", dateLabel: "批准日期", height: 100, tip: "" },
    frame: { id, kind: "frame", title: "报告底框", height: 160, tip: "" }
  };
  // 页面和报告底框是可编辑容器，其他报告组件以独立节点呈现，只需要一个空文本子节点。
  const isContainer = kind === "page" || kind === "frame";
  return { type: nodeType, block: blocks[kind], children: isContainer ? [emptyParagraph()] : [{ text: "" }] };
}

function restoreSavedContainer(node) {
  // 旧草稿的空白容器只有文本子节点，恢复时递归补成可编辑段落。
  const children = node.children
    .filter(SlateElement.isElement)
    .map(child => (isReportContainer(child) ? restoreSavedContainer(child) : child));
  return { ...node, children: children.length ? children : [emptyParagraph()] };
}

export function restoreReportPages(content) {
  const result = [];
  let body;
  for (const node of content) {
    if (isReportBlock(node, "cover")) {
      result.push(node);
      body = undefined;
      continue;
    }
    if (isReportPage(node)) {
      result.push(restoreSavedContainer(node));
      body = undefined;
      continue;
    }
    if (node === content.at(-1) && isEmptyParagraph(node)) continue;

    // 把旧草稿中连续的顶层正文节点收进一页，保留原有顺序。
    if (!body) {
      body = createReportNode("page");
      body.children = [];
      result.push(body);
    }
    body.children.push(isReportFrame(node) ? restoreSavedContainer(node) : node);
  }
  return result;
}

export function getReportBody(editor) {
  // 编辑器末尾的占位段落只用于输入，导出时去掉，避免额外分页。
  return editor && (!editor.isEmpty() || editor.children.some(isReportNode))
    ? stripTrailingPlaceholder(editor.getHtml(), editor.children)
    : "";
}

export async function renderRecordBody(report, captureForm, approvalData) {
  const content = restoreReportPages(structuredClone(report.content));
  const elements = Array.from(SlateNode.elements({ children: content }), ([node]) => node);
  const forms = elements.filter(node => isReportBlock(node, "form"));
  if (!forms.length) throw new Error("请先在报告配置中加入自定义表单组件并保存");

  // 沿用模板的页面和排版，只在本次预览中用所选记录生成的快照和后端审批数据替换动态块。
  const { html } = await captureForm();
  for (const node of forms) node.block = { ...node.block, html };
  if (approvalData) {
    const approvalNodes = Array.isArray(approvalData.approvalNodes) ? approvalData.approvalNodes : [];
    const approvals = Array.isArray(approvalData.approvals) ? approvalData.approvals : [];
    let approvalIndex = 0;
    for (const node of elements) {
      if (isReportBlock(node, "approvalNodes")) {
        node.block = { ...node.block, nodes: approvalNodes };
      } else if (isReportBlock(node, "approval")) {
        const current = approvals[approvalIndex++];
        node.block = { ...node.block, approver: current?.approver ?? "", date: current?.date ?? "" };
      }
    }
  }
  return getReportBody(createEditor({ content }));
}

function normalizeReportContainer(editor, node, path) {
  // 空容器或以报告组件结尾的容器末尾保留一个可输入的段落。
  const last = node.children.at(-1);
  const needsParagraph = !last || isReportNode(last) || SlateText.isText(last);
  if (needsParagraph) {
    SlateTransforms.insertNodes(editor, emptyParagraph(), { at: [...path, node.children.length] });
    if (SlateText.isText(last)) {
      SlateTransforms.removeNodes(editor, { at: [...path, node.children.length - 1] });
    }
  }
  return needsParagraph;
}

function normalizeReportRoot(editor) {
  // 键入正文时也自动包进页面，并清理页面外的空段落。
  const hasPage = editor.children.some(isReportPage);
  const index = editor.children.findIndex(child => !isReportPage(child) && !isReportBlock(child, "cover"));
  let handled = true;
  if (index === -1 && !hasPage) {
    SlateTransforms.insertNodes(editor, emptyParagraph(), { at: [editor.children.length] });
  } else if (index !== -1 && !isEmptyParagraph(editor.children[index])) {
    SlateTransforms.wrapNodes(editor, createReportNode("page"), { at: [index] });
  } else if (index !== -1 && hasPage) {
    SlateTransforms.removeNodes(editor, { at: [index] });
  } else {
    handled = false;
  }
  return handled;
}

function withExperimentReport(editor) {
  const { isVoid, normalizeNode } = editor;
  editor.isVoid = element => (isReportNode(element) && !isReportContainer(element)) || isVoid(element);
  // 分页整理只应用到启用了 experimentReportPages 的报告编辑器。
  if (editor.getConfig().EXTEND_CONF?.experimentReportPages) {
    editor.normalizeNode = entry => {
      const [node, path] = entry;
      const handled =
        (isReportContainer(node) && normalizeReportContainer(editor, node, path)) ||
        (path.length === 0 && normalizeReportRoot(editor));
      if (!handled) normalizeNode(entry);
    };
  }
  return editor;
}

// 首次加载时注册报告节点。Vite 热更新时使用已保存的标记避免重复注册。
if (!import.meta.hot?.data.experimentReportBlockRegistered) {
  Boot.registerModule({
    editorPlugin: withExperimentReport,
    renderElems: [
      {
        type: nodeType,
        renderElem({ block }, children) {
          const attrs = { "data-report-block": block.id, "aria-label": block.title || REPORT_BLOCK_NAMES[block.kind] };
          if (block.kind === "page") {
            return h("section.experiment-report-page", { attrs: { "data-report-page": block.id, ...attrs } }, children ?? []);
          }
          if (block.kind === "frame") {
            const height = reportNumber(block.height, 60, 1200, 160);
            return h(
              "section.experiment-report-frame",
              {
                attrs: {
                  "data-report-frame": block.id,
                  "data-frame-title": block.title || REPORT_BLOCK_NAMES.frame,
                  style: `min-height:${height}px`,
                  ...attrs
                }
              },
              children ?? []
            );
          }
          return h("div.experiment-report-block", {
            attrs,
            props: { contentEditable: false, innerHTML: renderReportBlock(block, true) }
          });
        }
      }
    ],
    // 序列化给预览和 PDF 使用的 HTML，编辑器的高亮等交互状态不写入输出。
    elemsToHtml: [
      {
        type: nodeType,
        elemToHtml(node, childrenHtml) {
          return renderReportBlock(node.block, false, stripTrailingPlaceholder(childrenHtml, node.children));
        }
      }
    ]
  });
  if (import.meta.hot) import.meta.hot.data.experimentReportBlockRegistered = true;
}
