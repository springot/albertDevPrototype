<template>
  <div class="experiment-grid-settings">
    <Form.ItemRest>
      <section v-for="group in groups" :key="group.key" class="experiment-grid-settings__group">
        <div class="experiment-grid-settings__heading">
          <strong>{{ group.label }}名称</strong>
          <span>{{ group.items.length }} / {{ MAX_TABLE_ITEMS }}</span>
        </div>
        <div class="experiment-grid-settings__items">
          <div v-for="(item, index) in group.items" :key="item.id" class="experiment-grid-settings__item">
            <Input
              :value="item.name"
              :aria-label="`第 ${index + 1} ${group.label}名称`"
              :placeholder="`${group.label} ${index + 1}`"
              @update:value="renameItem(group.key, item.id, $event)"
            />
            <Button size="small" type="text" danger :disabled="group.items.length === 1" @click="removeItem(group.key, item.id)">
              删除
            </Button>
          </div>
        </div>
        <Button block type="dashed" :disabled="group.items.length >= MAX_TABLE_ITEMS" @click="addItem(group.key, group.label)">
          添加{{ group.label }}
        </Button>
      </section>

      <section v-if="activeColumn" class="experiment-grid-settings__group">
        <label :for="columnSelectId"><strong>列宽</strong></label>
        <Select :id="columnSelectId" v-model:value="selectedColumn" :options="columnOptions" />
        <Radio.Group
          :value="getColumnWidth(activeColumn, grid.columns.length)"
          aria-label="列宽"
          class="experiment-grid-settings__widths"
          button-style="solid"
          @update:value="setWidth"
        >
          <Radio.Button v-for="denominator in grid.columns.length" :key="denominator" :value="denominator">
            1/{{ denominator }}
          </Radio.Button>
        </Radio.Group>
      </section>
    </Form.ItemRest>
  </div>
</template>

<script setup lang="ts">
import { Button, Form, Input, Radio, Select } from "ant-design-vue";
import { computed, inject, ref, useId, watch } from "vue";
import {
  createExperimentFieldId,
  createDefaultGrid,
  getColumnWidth,
  MAX_TABLE_ITEMS,
  type TableGrid
} from "./experimentFormModel";
import { reindexTableValue, type TableValue, updateFormTableValue } from "./experimentTableValues";

type DesignerState = {
  activeRule?: { field?: string; value?: TableValue } | null;
  getFormData: () => Record<string, unknown>;
  setFormData: (data: Record<string, unknown>) => void;
};

const props = defineProps<{ modelValue?: TableGrid }>();
const emit = defineEmits<{ "update:modelValue": [value: TableGrid] }>();

// 属性面板通过注入访问当前设计器，修改表格结构时同步处理设计值和预览值。
const designer = inject<{ setupState: DesignerState } | null>("designer", null);
const defaultGrid = createDefaultGrid();
const columnSelectId = useId();
const grid = computed(() => props.modelValue ?? defaultGrid);
const groups = computed(() => [
  { key: "columns" as const, label: "列", items: grid.value.columns },
  { key: "rows" as const, label: "行", items: grid.value.rows }
]);
const columnOptions = computed(() =>
  grid.value.columns.map((column, index) => ({ label: column.name || `列 ${index + 1}`, value: column.id }))
);
const selectedColumn = ref<string>();
const activeColumn = computed(() => grid.value.columns.find(column => column.id === selectedColumn.value));

watch(
  () => grid.value.columns,
  columns => {
    if (!activeColumn.value) selectedColumn.value = columns[0]?.id;
  },
  { immediate: true }
);

function addItem(key: keyof TableGrid, label: string) {
  const items = grid.value[key];
  if (items.length >= MAX_TABLE_ITEMS) return;
  replaceGrid({
    ...grid.value,
    [key]: [...items, { id: createExperimentFieldId(), name: `${label} ${items.length + 1}` }]
  });
}

function removeItem(key: keyof TableGrid, id: string) {
  if (grid.value[key].length <= 1) return;
  if (key === "rows") {
    replaceGrid({ ...grid.value, rows: grid.value.rows.filter(row => row.id !== id) });
    return;
  }
  const columns = grid.value.columns.filter(column => column.id !== id);
  replaceGrid({
    ...grid.value,
    columns: columns.map(column => ({
      ...column,
      width: getColumnWidth(column, columns.length) < columns.length ? column.width : undefined
    }))
  });
}

function beforeStructureChange(previous: TableGrid, next: TableGrid) {
  const state = designer?.setupState;
  const rule = state?.activeRule;
  if (!state || !rule?.field) return;

  const reindex = (value: TableValue | undefined) => reindexTableValue(value, previous, next);
  rule.value = reindex(rule.value);

  const formData = updateFormTableValue(state.getFormData(), rule.field, reindex);
  state.setFormData(formData as Record<string, unknown>);
}

function replaceGrid(next: TableGrid) {
  // 在替换网格前用旧行列位置匹配原值，避免删除中间行列时把数据移错。
  beforeStructureChange(grid.value, next);
  emit("update:modelValue", next);
}

function renameItem(key: keyof TableGrid, id: string, name: string) {
  const items = grid.value[key].map(item => (item.id === id ? { ...item, name } : item));
  emit("update:modelValue", { ...grid.value, [key]: items });
}

function setWidth(denominator: number) {
  const columns = grid.value.columns.map(column => {
    if (column.id !== selectedColumn.value) return column;
    return { ...column, width: denominator === grid.value.columns.length ? undefined : denominator };
  });
  emit("update:modelValue", { ...grid.value, columns });
}
</script>

<style scoped lang="scss">
.experiment-grid-settings {
  display: grid;
  gap: 16px;
  line-height: 1.5;
}
.experiment-grid-settings__group {
  display: grid;
  gap: 8px;
}
.experiment-grid-settings__heading,
.experiment-grid-settings__item {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}
.experiment-grid-settings__heading span {
  color: var(--el-text-color-secondary);
}
.experiment-grid-settings__items {
  display: grid;
  gap: 6px;
  max-height: 174px;
  overflow-y: auto;
}
.experiment-grid-settings__widths {
  max-height: 128px;
  overflow-y: auto;
}
</style>
