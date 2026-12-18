export const REPORT_BLOCK_NAMES = {
  cover: "封面",
  heading: "章节标题",
  paragraph: "正文段落",
  page: "页面",
  divider: "分隔线",
  form: "自定义表单",
  approvalNodes: "审批节点",
  approval: "报告批准",
  frame: "报告底框"
};

export const DEFAULT_APPROVAL_NODE_LABELS = ["编写", "校核", "审定", "会签"];

export const REPORT_ELEMENT_NAMES = {
  header: "页眉",
  footer: "页脚",
  watermark: "水印",
  background: "报告背景"
};

// 编辑、清空和后端校验使用同一套报告元素默认值。
export const createReportElements = () => ({
  header: { enabled: false, text: "", size: 12, align: "left" },
  footer: { enabled: false, text: "", size: 12, align: "center" },
  watermark: { enabled: false, text: "", size: 48, opacity: 15, angle: -30 },
  background: { enabled: false, color: "#f4f6fa" }
});

export function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

export const reportColor = (value, fallback = "#1f2937") => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

export function reportNumber(value, min, max, fallback) {
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
}
