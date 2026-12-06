import type { TableGrid } from "./experimentFormModel";

export type TableValue = Record<string, Record<string, string>>;
type TableValueUpdater = (value: TableValue | undefined) => TableValue;

export const rowKey = (index: number) => `row${index + 1}`;
export const columnKey = (index: number) => `column${index + 1}`;

// 用稳定的行列 ID 找回原有单元格值，再按新顺序生成 rowN 和 columnN 键。
export function reindexTableValue(value: TableValue | undefined, previous: TableGrid, next: TableGrid): TableValue {
  const oldRows = new Map(previous.rows.map((row, index) => [row.id, rowKey(index)]));
  const oldColumns = new Map(previous.columns.map((column, index) => [column.id, columnKey(index)]));

  return Object.fromEntries(
    next.rows.map((row, rowIndex) => {
      const oldRow = oldRows.get(row.id);
      const oldValues = oldRow ? value?.[oldRow] : undefined;
      const columns = next.columns.map((column, columnIndex) => {
        const oldColumn = oldColumns.get(column.id);
        return [columnKey(columnIndex), (oldColumn ? oldValues?.[oldColumn] : undefined) ?? ""];
      });
      return [rowKey(rowIndex), Object.fromEntries(columns)];
    })
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

// 表格字段可能位于分组或子表单中，递归更新对应字段的表格值。
export function updateFormTableValue(data: unknown, field: string, update: TableValueUpdater): unknown {
  if (Array.isArray(data)) return data.map(item => updateFormTableValue(item, field, update));
  if (!isRecord(data)) return data;

  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      key === field ? update(value as TableValue | undefined) : updateFormTableValue(value, field, update)
    ])
  );
}
