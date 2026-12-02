export const REPORT_BLOCK_NAMES = {
  cover: "封面",
  heading: "章节标题",
  paragraph: "正文段落",
  page: "页面",
  divider: "分隔线",
  form: "自定义表单"
} as const;

export const REPORT_ELEMENT_NAMES = {
  header: "页眉",
  footer: "页脚",
  watermark: "水印",
  background: "报告背景"
} as const;

export type BlockKind = keyof typeof REPORT_BLOCK_NAMES;
export type ElementKind = keyof typeof REPORT_ELEMENT_NAMES;
export type TextAlignment = "left" | "center" | "right";

interface TextStyle {
  size: number;
  color: string;
  bold: boolean;
}

export type ReportBlock = { id: string } & (
  | { kind: "cover"; title: string; unit: string; author: string; date: string }
  | ({ kind: "heading"; title: string } & TextStyle)
  | ({ kind: "paragraph"; title: string; text: string } & TextStyle)
  | { kind: "page" | "divider" }
  | { kind: "form"; title: string; html: string }
);

export interface MarginText {
  enabled: boolean;
  text: string;
  size: number;
  align: TextAlignment;
}

export interface ReportElements {
  header: MarginText;
  footer: MarginText;
  watermark: { enabled: boolean; text: string; size: number; opacity: number; angle: number };
  background: { enabled: boolean; color: string };
}

export interface ReportDraft {
  content: unknown[];
  elements: ReportElements;
}

export interface SavedReport extends ReportDraft {
  fileName: string;
}

export const createReportElements = (): ReportElements => ({
  header: { enabled: false, text: "", size: 12, align: "left" },
  footer: { enabled: false, text: "", size: 12, align: "center" },
  watermark: { enabled: false, text: "", size: 48, opacity: 15, angle: -30 },
  background: { enabled: false, color: "#f4f6fa" }
});

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export const reportColor = (value: string, fallback = "#1f2937") => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

export function reportNumber(value: number, min: number, max: number, fallback: number) {
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
}
