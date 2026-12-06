<template>
  <div class="experiment-grid">
    <h4 v-if="tableName" class="experiment-grid__title">{{ tableName }}</h4>
    <div ref="scrollArea" class="experiment-grid__scroll">
      <table :style="{ width: `${tableWidth}px` }" :aria-label="tableName || '二维表格'">
        <colgroup>
          <col :style="{ width: `${rowHeaderWidth}px` }" />
          <col v-for="(column, index) in grid.columns" :key="column.id" :style="{ width: `${columnWidths[index]}px` }" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" :title="headerName">{{ headerName }}</th>
            <th v-for="(column, index) in grid.columns" :key="column.id" scope="col" :title="column.name">
              {{ column.name || `列 ${index + 1}` }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, rowIndex) in grid.rows" :key="row.id" :style="{ height: `${rowHeight}px` }">
            <th scope="row" :title="row.name">{{ row.name || `行 ${rowIndex + 1}` }}</th>
            <td v-for="(column, columnIndex) in grid.columns" :key="column.id">
              <input
                type="text"
                :aria-label="`${row.name || `行 ${rowIndex + 1}`} · ${column.name || `列 ${columnIndex + 1}`}`"
                :value="modelValue?.[rowKey(rowIndex)]?.[columnKey(columnIndex)] ?? ''"
                :disabled="disabled"
                @input="updateCell(rowIndex, columnIndex, ($event.target as HTMLInputElement).value)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useResizeObserver } from "@vueuse/core";
import { computed, ref } from "vue";
import { createDefaultGrid, DEFAULT_ROW_HEIGHT, getColumnWidth, type TableGrid } from "./experimentFormModel";
import { columnKey, rowKey, type TableValue } from "./experimentTableValues";

const props = withDefaults(
  defineProps<{
    tableName?: string;
    headerName?: string;
    rowHeight?: number;
    grid?: TableGrid;
    modelValue?: TableValue;
    disabled?: boolean;
  }>(),
  { tableName: "二维表格", headerName: "项目", rowHeight: DEFAULT_ROW_HEIGHT, grid: createDefaultGrid }
);
const emit = defineEmits<{ "update:modelValue": [value: TableValue] }>();

const rowHeaderWidth = 104;
const minColumnWidth = 92;
const scrollArea = ref<HTMLDivElement>();
const availableWidth = ref(0);
useResizeObserver(scrollArea, ([entry]) => {
  availableWidth.value = entry.contentRect.width;
});

// 按配置的比例换算列宽，容器太窄时保留输入框的最小可用宽度。
const columnWidths = computed(() => {
  const denominators = props.grid.columns.map(column => getColumnWidth(column, props.grid.columns.length));
  const dataWidth = Math.max(availableWidth.value - rowHeaderWidth, Math.max(...denominators) * minColumnWidth);
  return denominators.map(denominator => dataWidth / denominator);
});
const tableWidth = computed(() => columnWidths.value.reduce((total, width) => total + width, rowHeaderWidth));

function updateCell(rowIndex: number, columnIndex: number, value: string) {
  // 单元格使用 row1/column1 这样的顺序键，更新后把整张表的值交回 FormCreate。
  const row = rowKey(rowIndex);
  const column = columnKey(columnIndex);
  emit("update:modelValue", { ...props.modelValue, [row]: { ...props.modelValue?.[row], [column]: value } });
}
</script>

<style scoped lang="scss">
.experiment-grid {
  min-width: 0;
}
.experiment-grid__title {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
}
.experiment-grid__scroll {
  overflow: auto;
}
table {
  table-layout: fixed;
  border-collapse: collapse;
}
th,
td {
  padding: 2px 6px;
  text-align: left;
  border: 1px solid var(--el-border-color);
}
th {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--el-fill-color-light);
}
input {
  box-sizing: border-box;
  width: 100%;
  height: 24px;
  padding: 1px 6px;
  color: inherit;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
}
input:focus {
  border-color: var(--el-color-primary);
  outline: 1px solid var(--el-color-primary);
}
</style>
