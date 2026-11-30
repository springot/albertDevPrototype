<template>
  <div class="data-board-page">
    <header class="board-heading">
      <div>
        <h2>数据看板 <span class="mock-badge">模拟数据</span></h2>
        <p>从计划到任务，让每一份进展清晰可见</p>
      </div>
      <el-button type="primary" :icon="Plus" @click="openDialog">自定义看板</el-button>
    </header>
    <div class="board-caption">
      <span class="board-caption-title">
        <i />我的看板 <b>{{ panels.length }}</b>
      </span>
      <span>独立统计条件 · 北京时间</span>
    </div>
    <section v-if="!panels.length" class="board-empty">
      <div class="empty-art" aria-hidden="true">
        <span class="empty-art__bars"><i /><i /><i /></span>
        <span class="empty-art__pie" /><span class="empty-art__line" />
      </div>
      <h3>创建你的第一张数据面板</h3>
      <p>选择统计卡、状态分布或占比图，组合属于你的工作视角</p>
      <el-button type="primary" plain :icon="Plus" @click="openDialog">自定义看板</el-button>
      <div class="empty-hints"><span>8 种面板类型</span><span>独立筛选条件</span><span>随时添加与移除</span></div>
    </section>
    <section v-else ref="boardGrid" class="board-grid" aria-label="自定义数据面板">
      <PanelCard
        v-for="panel in panels"
        :key="panel.id"
        :config="panel"
        :data-panel-id="panel.id"
        :style="placements.get(panel.id)"
        @close="removePanel(panel.id)"
        @move="movePanelByKey(panel.id, $event)"
      />
    </section>

    <el-dialog
      v-model="dialogVisible"
      title="自定义看板"
      width="760px"
      class="board-dialog"
      :close-on-click-modal="!adding"
      :close-on-press-escape="!adding"
      :show-close="!adding"
      destroy-on-close
    >
      <p class="dialog-description">选择一种面板类型，并设置本张面板的统计条件</p>
      <el-form label-position="top" :disabled="adding" @submit.prevent="addPanel">
        <el-form-item label="面板类型" required>
          <el-radio-group v-model="draft.type" class="panel-type-grid" aria-label="面板类型" @change="error = ''">
            <el-radio v-for="item in PANEL_OPTIONS" :key="item.value" :value="item.value" border>
              <span class="type-preview" :class="`type-preview--${item.chart}`" aria-hidden="true"><i /><i /><i /></span>
              <span>{{ item.label }}</span>
              <small>{{ panelHint(item.value) }}</small>
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="日期范围" required>
          <el-date-picker
            v-model="draft.dateRange"
            type="daterange"
            :format="DATE_FORMAT"
            :value-format="DATE_FORMAT"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            range-separator="至"
            unlink-panels
          />
        </el-form-item>
        <el-form-item v-if="selectedOption.people" label="人员名称">
          <el-input
            v-model="draft.person"
            placeholder="请输入人员名称，多个名称用逗号分隔"
            clearable
            maxlength="500"
            :prefix-icon="Search"
          />
          <div class="field-help">多个名称以逗号分隔，支持模糊匹配；留空查看全部人员及全部状态</div>
        </el-form-item>
        <el-form-item v-else :label="`${selectedOption.kind === 'plan' ? '计划' : '任务'}状态`" required>
          <el-checkbox-group v-model="draft.statuses" aria-label="展示状态">
            <el-checkbox v-for="status in STATUS_OPTIONS" :key="status.value" :value="status.value">{{
              status.label
            }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      </el-form>
      <template #footer>
        <el-button :disabled="adding" @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="adding" @click="addPanel">添加面板</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="dataBoard">
import { computed, reactive, ref, shallowRef, watch } from "vue";
import { Plus, Search } from "@element-plus/icons-vue";
import { useMediaQuery } from "@vueuse/core";
import Sortable from "sortablejs";
import PanelCard from "./PanelCard.vue";
import { placePanels } from "./layout";
import {
  PANEL_OPTIONS,
  STATUS_OPTIONS,
  getPanelOption,
  parsePeopleList,
  type DiagramRequest,
  type PanelConfig,
  type PanelType,
  type WorkStatus
} from "./model";
import { fetchDiagram } from "./api";
import { DATE_FORMAT, defaultDateRange, parseBusinessDate } from "./time";

// 初次进入保持空看板；各面板保留独立条件，不将配置写入本地存储。
const panels = ref<PanelConfig[]>([]);
const boardGrid = ref<HTMLElement>();
const compactScreen = useMediaQuery("(max-width: 850px)");
const drag = shallowRef<{ id: number; order: PanelConfig[] }>();
const placements = computed(() => placePanels(drag.value?.order ?? panels.value, compactScreen.value ? 1 : 3));
const dialogVisible = ref(false);
const adding = ref(false);
const error = ref("");
let nextId = 1;
const draft = reactive({
  type: "planStats" as PanelType,
  dateRange: defaultDateRange() as string[] | null,
  statuses: [1, 2, 3] as WorkStatus[],
  person: ""
});
const selectedOption = computed(() => getPanelOption(draft.type));
function panelHint(type: PanelType) {
  const option = getPanelOption(type);
  const chart = option.people ? "按人员" : option.chart === "stats" ? "数字统计" : option.chart === "pie" ? "状态占比" : "按时间";
  return `${option.kind === "plan" ? "计划" : "任务"} · ${chart}`;
}
function openDialog() {
  Object.assign(draft, { type: "planStats", dateRange: defaultDateRange(), statuses: [1, 2, 3], person: "" });
  error.value = "";
  dialogVisible.value = true;
}

async function addPanel() {
  if (adding.value) return;
  const [startTime, endTime] = draft.dateRange ?? [];
  const start = startTime && parseBusinessDate(startTime);
  const end = endTime && parseBusinessDate(endTime);
  if (!start || !end) {
    error.value = "请选择完整且有效的开始、结束日期";
    return;
  }
  if (start.isAfter(end)) {
    error.value = "结束日期不能早于开始日期";
    return;
  }
  if (!selectedOption.value.people && !draft.statuses.length) {
    error.value = "请至少选择一种状态";
    return;
  }
  // 提交前拍下本张面板的条件；不同面板各自请求和保存结果。
  const type = draft.type;
  const option = selectedOption.value;
  const request: DiagramRequest = {
    diagramType: option.diagramType,
    startTime,
    endTime,
    statusList: option.people ? [1, 2, 3] : [...draft.statuses],
    peopleList: option.people ? parsePeopleList(draft.person) : []
  };
  adding.value = true;
  error.value = "";
  try {
    const response = await fetchDiagram(request);
    drag.value = undefined;
    panels.value.push({ id: nextId++, type, request, response });
    dialogVisible.value = false;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "看板数据加载失败，请重试";
  } finally {
    adding.value = false;
  }
}

function removePanel(id: number) {
  drag.value = undefined;
  panels.value = panels.value.filter(panel => panel.id !== id);
}

function reorder(order: PanelConfig[], from: number, to: number) {
  const next = [...order];
  const [panel] = next.splice(from, 1);
  next.splice(to, 0, panel);
  return next;
}

function movePanelByKey(id: number, offset: -1 | 1) {
  if (drag.value) return;
  const from = panels.value.findIndex(panel => panel.id === id);
  const to = from + offset;
  if (from >= 0 && to >= 0 && to < panels.value.length) panels.value = reorder(panels.value, from, to);
}

watch(boardGrid, (grid, _, onCleanup) => {
  if (!grid) return;
  let pointer: MouseEvent | undefined;
  let lastMove: { x: number; y: number } | undefined;

  function previewMove() {
    const current = drag.value;
    if (!pointer || !current || !grid) return;
    const { clientX, clientY } = pointer;
    const target = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>(".panel-card[data-panel-id]");
    if (target?.parentElement !== grid) return;
    const { left, top } = grid.getBoundingClientRect();
    const x = clientX - left;
    const y = clientY - top;
    // 避免重排后指针下方换了卡片时，立即触发一次反向移动。
    if (lastMove && Math.hypot(x - lastMove.x, y - lastMove.y) < 16) return;
    const from = current.order.findIndex(panel => panel.id === current.id);
    const to = current.order.findIndex(panel => panel.id === Number(target.dataset.panelId));
    if (to < 0 || from < 0 || from === to) return;
    drag.value = { id: current.id, order: reorder(current.order, from, to) };
    lastMove = { x, y };
  }

  function trackPointer(event: MouseEvent) {
    pointer = event;
    previewMove();
  }

  function resetDrag() {
    drag.value = undefined;
    pointer = undefined;
    lastMove = undefined;
    window.removeEventListener("pointermove", trackPointer);
    window.removeEventListener("dragenter", trackPointer, true);
    window.removeEventListener("dragover", trackPointer, true);
    window.removeEventListener("scroll", previewMove, true);
    window.removeEventListener("keydown", cancelDrag);
  }

  function cancelDrag(event: KeyboardEvent) {
    if (event.key === "Escape") resetDrag();
  }

  // Sortable 负责拖动手柄、触屏和滚动，Vue 根据预览顺序移动卡片，保持图表实例和 DOM 一致。
  const sortable = Sortable.create(grid, {
    draggable: ".panel-card",
    handle: ".panel-drag-handle",
    fallbackTolerance: 5,
    sort: false,
    ghostClass: "panel-card--drag-placeholder",
    fallbackClass: "panel-card--drag-preview",
    onStart({ item }) {
      drag.value = { id: Number(item.dataset.panelId), order: panels.value };
      window.addEventListener("pointermove", trackPointer);
      window.addEventListener("dragenter", trackPointer, true);
      window.addEventListener("dragover", trackPointer, true);
      window.addEventListener("scroll", previewMove, true);
      window.addEventListener("keydown", cancelDrag);
    },
    onEnd(event: Sortable.SortableEvent & { originalEvent?: Event }) {
      const release = event.originalEvent;
      if (drag.value && pointer && release?.type !== "dragend" && !release?.type.endsWith("cancel")) {
        const target = document.elementFromPoint(pointer.clientX, pointer.clientY);
        if (grid.contains(target)) panels.value = drag.value.order;
      }
      resetDrag();
    }
  });
  onCleanup(() => {
    resetDrag();
    sortable.destroy();
  });
});
</script>

<style lang="scss">
@import "./index.scss";
</style>
