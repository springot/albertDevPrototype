<template>
  <!-- 画布保留图像角色，任务明细由左侧树形表格和悬浮提示提供。 -->
  <div ref="container" class="gantt-canvas" role="img" :aria-label="`计划任务时间图，共 ${rows.length} 行`" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Chart } from "@antv/g2";
import dayjs from "dayjs";
import type { GanttRow } from "./data";
import { getTimelinePosition, type CalendarColumn } from "./calendar";
import { BAR_COLORS, formatProgress, formatTaskDate, getOverdueDays, getTaskIntervals, getTaskStatus } from "./task";

/** 同一份行和列定义驱动 DOM、背景和 G2，now 是页面统一的统计时刻。 */
const props = defineProps<{
  rows: GanttRow[];
  start: string;
  days: number;
  columns: CalendarColumn[];
  width: number;
  rowHeight: number;
  now: string;
}>();
const emit = defineEmits<{ error: [message: string] }>();
const container = ref<HTMLDivElement>();
let chart: Chart | undefined;
let rendering = false;
let pending = false;
let disposed = false;

/** 使用 DOM 的 textContent 填充接口内容，避免 Tooltip 将任务名称等文本解释成 HTML。 */
function renderTooltip(row?: GanttRow): HTMLElement {
  const root = document.createElement("div");
  root.className = "project-gantt-tooltip";
  if (!row) return root;
  const heading = document.createElement("strong");
  heading.textContent = row.name;
  root.appendChild(heading);
  const items: [string, string][] = [
    [row.kind === "plan" ? "计划编码" : "任务编码", row.code || "—"],
    ["计划开始时间", formatTaskDate(row.plannedStartTime)],
    ["计划结束时间", formatTaskDate(row.plannedEndTime)]
  ];
  if (row.kind === "plan")
    items.push(["预计进度", formatProgress(row.planProgress)], ["实际进度", formatProgress(row.actualProgress)]);
  else items.push(["实际开始时间", formatTaskDate(row.actualStartTime)], ["实际结束时间", formatTaskDate(row.actualEndTime)]);
  items.push(["责任人", row.owner || "—"]);
  const overdue = getOverdueDays(row, dayjs(props.now));
  items.push([row.kind === "plan" ? "计划状态" : "任务状态", overdue ? `逾期 ${overdue} 天` : getTaskStatus(row)]);
  items.forEach(([label, value], index) => {
    const line = document.createElement("div");
    const name = document.createElement("span");
    const content = document.createElement("span");
    name.textContent = label;
    content.textContent = value;
    if (overdue && index === items.length - 1) content.className = "overdue-value";
    line.append(name, content);
    root.appendChild(line);
  });
  return root;
}

/** 每个业务行只有一条轨道，绘制由日期切分出的连续色段。 */
async function renderChart() {
  if (!chart || disposed) return;
  if (rendering) {
    pending = true;
    return;
  }
  rendering = true;
  try {
    const windowStart = dayjs(props.start);
    const data = props.rows.flatMap(row =>
      getTaskIntervals(row, dayjs(props.now)).flatMap(interval => {
        const from = interval.start.diff(windowStart, "day");
        const to = interval.end.diff(windowStart, "day");
        if (to <= 0 || from >= props.days || to <= from) return [];
        return [
          {
            rowKey: row.key,
            type: interval.type,
            from: getTimelinePosition(Math.max(0, from), props.columns),
            to: getTimelinePosition(Math.min(props.days, to), props.columns)
          }
        ];
      })
    );
    const rowMap = new Map(props.rows.map(row => [row.key, row]));
    chart.options({
      type: "interval",
      width: props.width,
      height: Math.max(1, props.rows.length) * props.rowHeight,
      padding: 0,
      margin: 0,
      inset: 0,
      data,
      coordinate: { transform: [{ type: "transpose" }] },
      encode: { x: "rowKey", y: ["from", "to"], color: "type" },
      scale: {
        // 所有色段共享同一个行键，固定行域保证折叠、追加后仍与左侧表格对齐。
        x: {
          domain: props.rows.map(row => row.key),
          paddingInner: 0.5,
          paddingOuter: 0.25
        },
        y: { domain: [0, props.width], nice: false, zero: false },
        color: { domain: Object.keys(BAR_COLORS), range: Object.values(BAR_COLORS) }
      },
      axis: false,
      legend: false,
      animate: false,
      style: { radius: 0, fillOpacity: 1 },
      interaction: {
        tooltip: {
          shared: false,
          mount: document.body,
          render: (_event: unknown, { title }: { title?: string }) => renderTooltip(rowMap.get(String(title)))
        }
      },
      // 标题仅用作回查行的内部键，最终展示内容完全由安全的 DOM 提示函数生成。
      tooltip: { title: "rowKey", items: [{ name: "行", field: "rowKey" }] }
    });

    console.log("甘特图渲染数据", chart.options());
    await chart.render();
    emit("error", "");
  } catch (error) {
    if (!disposed) {
      console.error("甘特图渲染失败", error);
      emit("error", "甘特图加载失败，请刷新重试");
    }
  } finally {
    rendering = false;
    // 并发变更只补画最新一帧，避免加载更多时多个异步 render 相互覆盖。
    if (pending && !disposed) {
      pending = false;
      void renderChart();
    }
  }
}
onMounted(() => {
  chart = new Chart({ container: container.value!, autoFit: false });
  void renderChart();
});
watch(
  () => [props.rows, props.start, props.days, props.columns, props.width, props.now],
  () => void renderChart(),
  { flush: "post" }
);
onBeforeUnmount(() => {
  disposed = true;
  chart?.destroy();
  chart = undefined;
});
</script>

<style>
/* Tooltip 挂到 body，使用唯一全局类名，防止被表格滚动容器裁切。 */
.project-gantt-tooltip {
  min-width: 270px;
  color: var(--el-text-color-primary);
  font-size: 12px;
}
.project-gantt-tooltip > strong {
  display: block;
  max-width: 340px;
  margin-bottom: 12px;
  white-space: normal;
}
.project-gantt-tooltip > div {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  margin: 7px 0;
}
.project-gantt-tooltip > div > span:first-child {
  color: var(--el-text-color-secondary);
}
.project-gantt-tooltip .overdue-value {
  color: #e5484d;
  font-weight: 600;
}
</style>
