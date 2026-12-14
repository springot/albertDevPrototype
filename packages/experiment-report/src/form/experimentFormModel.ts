import type { InjectionKey } from "vue";

export const MAX_TABLE_ITEMS = 99;
export const DEFAULT_ROW_HEIGHT = 40;
export const EXPERIMENT_TIME_FORMAT = "YYYY-MM-DD HH:mm:ss";
export const experimentReportSnapshotKey = Symbol("experimentReportSnapshot");

export type SnapshotTask = (signal: AbortSignal) => Promise<void>;
export const experimentReportSnapshotTaskKey: InjectionKey<(task: SnapshotTask) => void> = Symbol("experimentReportSnapshotTask");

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

export interface FormConfiguration {
  definition: FormDefinition;
  revision: string;
}

export interface FormRecordInput {
  revision: string;
  name: string;
  code: string;
  values: Record<string, unknown>;
}

export interface FormRecordSummary {
  id: string;
  name: string;
  code: string;
  savedAt: string;
}

export interface SavedFormRecord extends FormRecordSummary, FormRecordInput {
  definition: FormDefinition;
}

export interface ExperimentUnitQuery {
  plantId: string;
  unitId: string;
}

export interface ExperimentCurveQuery extends ExperimentUnitQuery {
  start: number;
  end: number;
}

export interface ExperimentCurveValue {
  query: ExperimentCurveQuery;
  data: [number[], ...number[][]];
  options: {
    title: string;
    scales: { x: { time: boolean } };
    series: [{}, ...{ label: string; stroke: string; width: number }[]];
  };
}

export interface ExperimentParameterValue {
  query: ExperimentUnitQuery;
  columns: { title: string; dataIndex: "name" | "code"; key: string }[];
  dataSource: { name: string; code: string }[];
}

let sequence = 0;

export function createExperimentFieldId() {
  return `experiment${Date.now().toString(36)}${(++sequence).toString(36)}`;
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
