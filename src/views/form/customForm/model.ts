export const MAX_TABLE_ITEMS = 99;
export const DEFAULT_ROW_HEIGHT = 40;
export const CURVE_TIME_FORMAT = "YYYY-MM-DD HH:mm:ss";

export const CURVE_FREQUENCIES = [
  { label: "1分钟", value: 60 },
  { label: "10分钟", value: 600 },
  { label: "1小时", value: 3600 },
  { label: "1天", value: 86400 }
];

export interface TableRow {
  id: string;
  name: string;
}

export interface TableColumn extends TableRow {
  width?: number;
}

export interface TableGrid {
  rows: TableRow[];
  columns: TableColumn[];
}

export interface FormDefinition {
  rules: unknown[];
  options: Record<string, unknown>;
}

export interface FormEntry {
  // 定位填写时的表单定义版本，服务端据此检查配置是否在填写期间变更。
  revision: string;
  values: Record<string, unknown>;
  curveQueries?: CurveQueries;
}

export interface SavedFormEntry extends FormEntry {
  savedAt: string;
}

export interface FillableForm {
  definition: FormDefinition;
  revision: string;
  entry: SavedFormEntry | null;
}

export interface FormRecordInput extends FormEntry {
  name: string;
  code: string;
}

export interface FormRecordSummary {
  id: string;
  name: string;
  code: string;
  savedAt: string;
}

export interface SavedFormRecord extends FormRecordSummary, SavedFormEntry {
  definition: FormDefinition;
}

export interface CurveQuery {
  name: string;
  start: number;
  end: number;
  frequency: number;
}

// 键是业务曲线组件的 ID，值是生成报表时需要重放的查询条件。
export type CurveQueries = Record<string, CurveQuery>;

export interface CurveResult {
  timestamps: number[];
  series: { name: string; values: number[] }[];
}

let sequence = 0;

export function createBusinessId() {
  return `business${Date.now().toString(36)}${(++sequence).toString(36)}`;
}

export function createDefaultGrid(): TableGrid {
  return {
    rows: [
      { id: "row1", name: "行 1" },
      { id: "row2", name: "行 2" }
    ],
    columns: [
      { id: "column1", name: "列 1" },
      { id: "column2", name: "列 2" }
    ]
  };
}

export function getColumnWidth(column: TableColumn, count: number) {
  return Math.min(Math.max(column.width ?? count, 1), count);
}
