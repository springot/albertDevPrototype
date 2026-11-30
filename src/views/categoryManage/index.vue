<template>
  <div class="category-manage table-box">
    <a-config-provider :locale="zhCN" :theme="antTheme">
      <div class="card table-main">
        <div class="category-toolbar">
          <a-button type="primary" :disabled="busy" @click="openAddModal()">
            <template #icon><PlusOutlined /></template>
            添加分类
          </a-button>
          <a-button v-if="queryFailed" :disabled="busy" @click="loadCategories">重新加载</a-button>
          <span class="category-tip">共 {{ rowContexts.size }} 个分类；拖至行上/下方成为同级，中部成为下级</span>
          <span v-if="dropTarget" class="category-drop-tip" role="status">{{ dropHint }}</span>
        </div>

        <div
          class="category-table"
          @dragenter.capture="handleTableDragOver"
          @dragover.capture="handleTableDragOver"
          @drop.capture="dropCategory"
          @dragleave.capture="handleTableDragLeave"
        >
          <a-table
            row-key="id"
            :columns="columns"
            :data-source="categories"
            :loading="loading"
            :pagination="false"
            :expanded-row-keys="expandedRowKeys"
            :row-class-name="rowClassName"
            :scroll="{ x: 780 }"
            :locale="{ emptyText: queryFailed ? '分类加载失败，请点击“重新加载”重试' : '暂无分类，点击上方“添加分类”开始创建' }"
            bordered
            @expanded-rows-change="updateExpandedRows"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'name'">
                <span class="category-name">{{ record.name }}</span>
              </template>
              <template v-else-if="column.key === 'sort'">
                <a-space :size="6">
                  <span class="sort-number">{{ (rowContexts.get(record.id)?.index ?? 0) + 1 }}</span>
                  <a-tooltip title="上移" :open="draggedId ? false : undefined">
                    <a-button
                      size="small"
                      aria-label="上移"
                      :disabled="!canMove(record.id, -1)"
                      @click="moveCategory(record.id, -1)"
                    >
                      <template #icon><ArrowUpOutlined /></template>
                    </a-button>
                  </a-tooltip>
                  <a-tooltip title="下移" :open="draggedId ? false : undefined">
                    <a-button
                      size="small"
                      aria-label="下移"
                      :disabled="!canMove(record.id, 1)"
                      @click="moveCategory(record.id, 1)"
                    >
                      <template #icon><ArrowDownOutlined /></template>
                    </a-button>
                  </a-tooltip>
                  <a-tooltip title="拖动到行上/下方成为同级，中部成为下级" :open="draggedId ? false : undefined">
                    <a-button
                      size="small"
                      class="drag-handle"
                      aria-label="拖动排序"
                      :draggable="true"
                      :disabled="busy"
                      @dragstart="startDrag($event, record.id)"
                      @dragend="resetDrag"
                    >
                      <template #icon><HolderOutlined /></template>
                    </a-button>
                  </a-tooltip>
                </a-space>
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-space :size="8">
                  <a-tooltip title="添加下级分类" :open="draggedId ? false : undefined">
                    <a-button type="link" aria-label="添加下级分类" :disabled="busy" @click="openAddModal(record.id)">
                      <template #icon><PlusOutlined /></template>
                    </a-button>
                  </a-tooltip>
                  <a-button type="link" :disabled="busy" @click="openEditModal(record.id)">
                    <template #icon><EditOutlined /></template>
                    编辑
                  </a-button>
                  <a-popconfirm
                    :title="`确定删除“${record.name}”吗？`"
                    :description="record.children?.length ? '该分类下的所有下级分类也将一并删除。' : undefined"
                    ok-text="删除"
                    cancel-text="取消"
                    :ok-button-props="{ danger: true, loading: deletingId === record.id, disabled: busy }"
                    @confirm="deleteCategory(record.id)"
                  >
                    <a-button type="link" danger :disabled="busy">
                      <template #icon><DeleteOutlined /></template>
                      删除
                    </a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </div>

        <a-modal
          v-model:open="modalOpen"
          :title="editingId ? '编辑分类' : parentId ? '添加下级分类' : '添加分类'"
          :ok-text="editingId ? '保存' : '添加'"
          cancel-text="取消"
          :confirm-loading="saving"
          :cancel-button-props="{ disabled: saving }"
          :closable="!saving"
          :mask-closable="!saving"
          :keyboard="!saving"
          destroy-on-close
          @ok="submitCategory"
          @after-open-change="focusNameInput"
        >
          <a-form layout="vertical" @submit.prevent="submitCategory">
            <a-form-item label="上级分类">
              <span>{{ parentId ? rowContexts.get(parentId)?.node.name : "无（一级分类）" }}</span>
            </a-form-item>
            <a-form-item label="分类名称" required :validate-status="nameError ? 'error' : undefined" :help="nameError">
              <a-input
                ref="nameInput"
                v-model:value="categoryName"
                placeholder="请输入分类名称"
                :maxlength="50"
                :disabled="saving"
                show-count
                allow-clear
                @input="nameError = ''"
                @press-enter.prevent="submitCategory"
              />
            </a-form-item>
          </a-form>
        </a-modal>
      </div>
    </a-config-provider>
  </div>
</template>

<script setup lang="ts" name="categoryManage">
import { computed, nextTick, onDeactivated, onMounted, ref } from "vue";
import {
  Button as AButton,
  ConfigProvider as AConfigProvider,
  Form as AForm,
  FormItem as AFormItem,
  Input as AInput,
  Modal as AModal,
  Popconfirm as APopconfirm,
  Space as ASpace,
  Table as ATable,
  Tooltip as ATooltip,
  message,
  theme
} from "ant-design-vue";
import type { TableColumnsType } from "ant-design-vue";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EditOutlined,
  HolderOutlined,
  PlusOutlined
} from "@ant-design/icons-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import { useGlobalStore } from "@/stores/modules/global";
import { addCategory, editCategory, queryCategories, removeCategory, sortCategory } from "@/api/modules/category";
import type { Category } from "@/api/modules/category";

interface RowContext {
  node: Category;
  siblings: Category[];
  index: number;
  parentId?: string;
}

const globalStore = useGlobalStore();
const antTheme = computed(() => ({
  algorithm: globalStore.isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
  token: { colorPrimary: globalStore.primary }
}));
const categories = ref<Category[]>([]);
const loading = ref(false);
const queryFailed = ref(false);
const saving = ref(false);
const sorting = ref(false);
const deletingId = ref<string>();
const busy = computed(() => loading.value || saving.value || sorting.value || !!deletingId.value);
const expandedRowKeys = ref<string[]>([]);
const columns: TableColumnsType<Category> = [
  { title: "分类名称", dataIndex: "name", key: "name" },
  { title: "排序", key: "sort", width: 220, align: "center" },
  { title: "操作", key: "actions", width: 240, align: "center" }
];

// 始终从树中获取兄弟列表，避免表格展开后的行索引影响排序。
const rowContexts = computed(() => {
  const contexts = new Map<string, RowContext>();
  const visit = (siblings: Category[], parentId?: string) => {
    siblings.forEach((node, index) => {
      contexts.set(node.id, { node, siblings, index, parentId });
      if (node.children?.length) visit(node.children, node.id);
    });
  };
  visit(categories.value);
  return contexts;
});

const loadCategories = async () => {
  loading.value = true;
  resetDrag();
  try {
    const { data } = await queryCategories();
    categories.value = data;
    queryFailed.value = false;
    expandedRowKeys.value = expandedRowKeys.value.filter(key => !!rowContexts.value.get(key)?.node.children?.length);
    return true;
  } catch {
    // 请求封装已展示错误；查询失败时保留当前列表。
    queryFailed.value = true;
    return false;
  } finally {
    loading.value = false;
  }
};

const updateExpandedRows = (keys: (string | number)[]) => {
  expandedRowKeys.value = keys.map(String);
};

const modalOpen = ref(false);
const editingId = ref<string>();
const parentId = ref<string>();
const categoryName = ref("");
const nameError = ref("");
const nameInput = ref<InstanceType<typeof AInput>>();

const openAddModal = (id?: string) => {
  if (busy.value) return;
  editingId.value = undefined;
  parentId.value = id;
  categoryName.value = "";
  nameError.value = "";
  modalOpen.value = true;
};

const openEditModal = (id: string) => {
  if (busy.value) return;
  const context = rowContexts.value.get(id);
  if (!context) return;
  editingId.value = id;
  parentId.value = context.parentId;
  categoryName.value = context.node.name;
  nameError.value = "";
  modalOpen.value = true;
};

const focusNameInput = async (open: boolean) => {
  if (open) {
    await nextTick();
    nameInput.value?.focus();
  }
};

const submitCategory = async () => {
  if (!modalOpen.value || busy.value) return;
  const editingContext = editingId.value ? rowContexts.value.get(editingId.value) : undefined;
  if (editingId.value && !editingContext) {
    nameError.value = "当前分类已不存在，请关闭弹窗后重试";
    return;
  }
  const name = categoryName.value.trim();
  if (!name) {
    nameError.value = "请输入分类名称，不能只包含空格";
    return;
  }
  const parent = parentId.value ? rowContexts.value.get(parentId.value)?.node : undefined;
  if (parentId.value && !parent) {
    nameError.value = "上级分类已不存在，请关闭弹窗后重新添加";
    return;
  }
  const siblings = parent ? (parent.children ?? []) : categories.value;
  if (siblings.some(node => node.name === name && node.id !== editingId.value)) {
    nameError.value = "同一父分类下已存在该分类名称";
    return;
  }
  const currentEditingId = editingId.value;
  const currentParentId = parentId.value;
  saving.value = true;
  try {
    if (currentEditingId && editingContext) {
      await editCategory({
        id: currentEditingId,
        name,
        parentId: currentParentId ?? null,
        sort: editingContext.node.sort ?? editingContext.index + 1
      });
    } else {
      await addCategory({ name, parentId: currentParentId ?? null });
    }
    modalOpen.value = false;
    const loaded = await loadCategories();
    if (
      loaded &&
      !currentEditingId &&
      currentParentId &&
      rowContexts.value.get(currentParentId)?.node.children?.length &&
      !expandedRowKeys.value.includes(currentParentId)
    ) {
      expandedRowKeys.value.push(currentParentId);
    }
  } catch {
    // 请求封装已展示错误；保存失败时保留弹窗和输入内容供重试。
  } finally {
    saving.value = false;
  }
};

const canMove = (id: string, offset: number) => {
  const context = rowContexts.value.get(id);
  return !busy.value && !!context && context.index + offset >= 0 && context.index + offset < context.siblings.length;
};

const saveCategoryOrder = async (context: RowContext, parentId: string | undefined, sort: number) => {
  sorting.value = true;
  try {
    await sortCategory({ id: context.node.id, name: context.node.name, parentId: parentId ?? null, sort });
    const loaded = await loadCategories();
    if (
      loaded &&
      parentId &&
      rowContexts.value.get(parentId)?.node.children?.length &&
      !expandedRowKeys.value.includes(parentId)
    ) {
      expandedRowKeys.value.push(parentId);
    }
  } catch {
    // 请求封装已展示错误；接口成功前不改变本地树，失败时保留原顺序和层级。
  } finally {
    sorting.value = false;
  }
};

const moveCategory = async (id: string, offset: number) => {
  const context = rowContexts.value.get(id);
  if (!context || !canMove(id, offset)) return;
  await saveCategoryOrder(context, context.parentId, context.index + offset + 1);
};

const deleteCategory = async (id: string) => {
  if (busy.value || !rowContexts.value.has(id)) return;
  deletingId.value = id;
  try {
    await removeCategory(id);
    await loadCategories();
  } catch {
    // 请求封装已展示错误；删除失败时不移除本地行。
  } finally {
    deletingId.value = undefined;
  }
};

const draggedId = ref<string>();
const dropTarget = ref<{ id: string; position: "before" | "inside" | "after" }>();
const dropHint = computed(() => {
  const target = dropTarget.value;
  const name = target ? rowContexts.value.get(target.id)?.node.name : "";
  if (!target) return "";
  if (target.position === "inside") return `松手后成为“${name}”的下级`;
  return `松手后插入“${name}”${target.position === "before" ? "上方" : "下方"}，与它同级`;
});

const resetDrag = () => {
  draggedId.value = undefined;
  dropTarget.value = undefined;
};

const startDrag = (event: DragEvent, id: string) => {
  console.debug("category-drag-check:start", id);
  if (busy.value || !event.dataTransfer || !rowContexts.value.has(id)) {
    event.preventDefault();
    return;
  }
  draggedId.value = id;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", id);
};

const getDropTarget = (event: DragEvent): typeof dropTarget.value => {
  console.log("getDropTarget", event);

  const table = event.currentTarget as HTMLElement;
  const row = event.target instanceof Element ? event.target.closest<HTMLTableRowElement>("tr[data-row-key]") : null;
  if (!row || !table.contains(row)) return;
  const id = row.dataset.rowKey;
  const source = draggedId.value ? rowContexts.value.get(draggedId.value) : undefined;
  const target = id ? rowContexts.value.get(id) : undefined;
  if (busy.value || !source || !target) return;
  // 目标不能是自己或自己的后代，否则移动整棵子树会形成循环。
  let ancestor: RowContext | undefined = target;
  while (ancestor) {
    if (ancestor.node.id === source.node.id) return;
    ancestor = ancestor.parentId ? rowContexts.value.get(ancestor.parentId) : undefined;
  }
  // 整行分为三个宽区域，不需要瞄准行与行之间的缝隙。
  const rect = row.getBoundingClientRect();
  const ratio = rect.height ? (event.clientY - rect.top) / rect.height : 0.5;
  return { id: target.node.id, position: ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "inside" };
};

const handleTableDragOver = (event: DragEvent) => {
  console.log("handleTableDragOver", draggedId.value);
  if (!draggedId.value) return;
  const target = getDropTarget(event);
  console.debug("category-drag-check:over", target?.id, event.target instanceof Element ? event.target.tagName : "none");
  dropTarget.value = target;
  if (!target) {
    if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
    return;
  }
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
};

const handleTableDragLeave = (event: DragEvent) => {
  console.log("handleTableDragLeave", event);

  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  // 行内元素之间切换也会触发 dragleave，仅在指针真正离开表格时清除提示。
  if (event.clientX < rect.left || event.clientX >= rect.right || event.clientY < rect.top || event.clientY >= rect.bottom) {
    dropTarget.value = undefined;
  }
};

const dropCategory = async (event: DragEvent) => {
  console.debug("category-drag-check:drop", draggedId.value);
  if (!draggedId.value) return;
  event.preventDefault();
  event.stopPropagation();
  // 松手时重新读取当前行，不依赖之前的 dragover 或 dragleave 状态。
  const target = getDropTarget(event);
  const source = rowContexts.value.get(draggedId.value);
  if (!source || !target) {
    resetDrag();
    return;
  }
  const targetContext = rowContexts.value.get(target.id);
  if (!targetContext) {
    resetDrag();
    return;
  }
  const destination = target.position === "inside" ? (targetContext.node.children ?? []) : targetContext.siblings;
  if (destination.some(node => node.id !== source.node.id && node.name === source.node.name)) {
    message.warning("目标父分类下已存在同名分类，无法移动");
    resetDrag();
    return;
  }
  // 排除拖动源后计算目标位置，将层级和排序交给后端保存，不再直接修改本地树。
  const siblings = destination.filter(node => node.id !== source.node.id);
  const nextParentId = target.position === "inside" ? target.id : targetContext.parentId;
  const sort =
    target.position === "inside"
      ? siblings.length + 1
      : siblings.findIndex(node => node.id === target.id) + (target.position === "after" ? 2 : 1);
  resetDrag();
  if (nextParentId === source.parentId && sort === source.index + 1) return;
  await saveCategoryOrder(source, nextParentId, sort);
};

const rowClassName = (record: Category) => {
  if (draggedId.value === record.id) return "category-dragging";
  if (dropTarget.value?.id === record.id) return `category-drop-${dropTarget.value.position}`;
  return "";
};

onMounted(loadCategories);

onDeactivated(() => {
  resetDrag();
  modalOpen.value = false;
});
</script>

<style scoped lang="scss">
.category-manage {
  .table-main {
    overflow: auto;
  }

  .category-toolbar {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    margin-bottom: 18px;
  }

  .category-tip {
    font-size: 14px;
    color: var(--el-text-color-secondary);
  }

  .category-name {
    overflow-wrap: anywhere;
  }

  .category-drop-tip {
    position: absolute;
    bottom: -16px;
    left: 0;
    font-size: 12px;
    color: var(--el-color-primary);
    pointer-events: none;
  }

  .sort-number {
    min-width: 24px;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-secondary);
  }

  .drag-handle:not(:disabled) {
    cursor: grab;

    &:active {
      cursor: grabbing;
    }
  }

  :deep(.category-dragging) {
    opacity: 0.45;
  }

  // 图标始终透传鼠标事件给手柄，起拖时不再改变拖动源的 pointer-events。
  .drag-handle :deep(*) {
    pointer-events: none;
  }

  :deep(.category-drop-before > td),
  :deep(.category-drop-inside > td),
  :deep(.category-drop-after > td) {
    background-color: var(--el-color-primary-light-9) !important;
  }

  :deep(.category-drop-inside > td) {
    box-shadow:
      inset 0 2px var(--el-color-primary),
      inset 0 -2px var(--el-color-primary);
  }

  :deep(.category-drop-before > td) {
    box-shadow: inset 0 3px var(--el-color-primary);
  }

  :deep(.category-drop-after > td) {
    box-shadow: inset 0 -3px var(--el-color-primary);
  }
}
</style>
