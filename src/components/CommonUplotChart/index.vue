<template>
  <div ref="chartRef" class="common-uplot-chart" :style="chartStyle">
    <el-button
      v-show="isZoomed"
      class="restore-zoom-button"
      type="primary"
      :icon="Refresh"
      :disabled="!chartReady"
      @click="restoreZoom"
    >
      恢复缩放
    </el-button>
    <div v-show="tooltipVisible" ref="tooltipRef" class="uplot-tooltip" :style="tooltipStyle">
      <div class="tooltip-title">{{ tooltipTitle }}</div>
      <div ref="tooltipSeriesListRef" class="tooltip-series-list">
        <div v-for="item in tooltipSeries" :key="item.label" class="tooltip-row">
          <span class="tooltip-marker" :style="{ backgroundColor: item.color }"></span>
          <span class="tooltip-label">{{ item.label }}</span>
          <span class="tooltip-value">{{ item.value }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" name="CommonUplotChart">
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { CSSProperties } from "vue";
import { Refresh } from "@element-plus/icons-vue";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";

export type CommonUplotTooltipItem = {
  label: string;
  value: string;
  color: string;
};

type CommonUplotOptions = Omit<uPlot.Options, "width" | "height" | "hooks"> & {
  hooks?: uPlot.Hooks.Arrays;
};

type TooltipFormatterParams = {
  self: uPlot;
  data: uPlot.AlignedData;
  idx: number;
};

interface Props {
  data: uPlot.AlignedData | null;
  options: CommonUplotOptions;
  height?: number;
  minWidth?: number;
  legendWidth?: number;
  legendGap?: number;
  tooltipFormatter?: (params: TooltipFormatterParams) => {
    title: string;
    series: CommonUplotTooltipItem[];
  };
}

const props = withDefaults(defineProps<Props>(), {
  height: 600,
  minWidth: 320,
  legendWidth: 220,
  legendGap: 18
});

const chartRef = ref<HTMLDivElement>();
const tooltipRef = ref<HTMLDivElement>();
const tooltipSeriesListRef = ref<HTMLDivElement>();
const chartReady = ref(false);
const isZoomed = ref(false);
const tooltipVisible = ref(false);
const tooltipTitle = ref("");
const tooltipSeries = ref<CommonUplotTooltipItem[]>([]);
const tooltipStyle = ref<CSSProperties>({});

let chartInstance: uPlot | null = null;
let resizeObserver: ResizeObserver | null = null;
let initialXRange: { min: number; max: number } | null = null;

const chartStyle = computed<CSSProperties>(() => ({
  minHeight: `${props.height + 96}px`,
  "--common-uplot-legend-width": `${props.legendWidth}px`,
  "--common-uplot-legend-gap": `${props.legendGap}px`,
  "--common-uplot-height": `${props.height}px`
}));

const getPlotWidth = () => {
  return Math.max(Math.floor((chartRef.value?.clientWidth || 0) - props.legendWidth - props.legendGap), props.minWidth);
};

const syncInitialXRange = (self: uPlot) => {
  const min = self.scales.x.min;
  const max = self.scales.x.max;

  if (typeof min !== "number" || typeof max !== "number") {
    initialXRange = null;
    return;
  }

  initialXRange = { min, max };
  updateZoomState(self, "x");
};

const getSeriesColor = (self: uPlot, series: uPlot.Series, seriesIdx: number) => {
  if (typeof series.stroke === "string") return series.stroke;
  if (typeof series.stroke !== "function") return "var(--el-color-primary)";
  const color = series.stroke(self, seriesIdx);
  return typeof color === "string" ? color : "var(--el-color-primary)";
};

const formatDefaultTooltip = (self: uPlot, idx: number) => {
  const data = self.data;
  if (!data) return { title: "", series: [] };

  const titleValue = data[0][idx] as number | string | null;
  const xSeries = self.series[0];
  const title =
    titleValue == null
      ? ""
      : typeof xSeries.value === "function"
        ? String(xSeries.value(self, titleValue as number, 0, idx))
        : String(titleValue);
  const series = self.series.reduce<CommonUplotTooltipItem[]>((items, item, seriesIdx) => {
    if (seriesIdx === 0 || item.show === false) return items;

    const rawValue = data[seriesIdx][idx] as number | null;
    const value = typeof item.value === "function" ? item.value(self, rawValue as number, seriesIdx, idx) : rawValue;

    items.push({
      label: String(item.label || `Series ${seriesIdx}`),
      value: value == null ? "" : String(value),
      color: getSeriesColor(self, item, seriesIdx)
    });

    return items;
  }, []);

  return { title, series };
};

const updateZoomState = (self: uPlot, scaleKey: string) => {
  if (scaleKey !== "x" || !initialXRange) return;
  const xScale = self.scales.x;
  const min = xScale.min;
  const max = xScale.max;

  isZoomed.value =
    typeof min === "number" &&
    typeof max === "number" &&
    (Math.abs(min - initialXRange.min) > 0.001 || Math.abs(max - initialXRange.max) > 0.001);
};

const updateTooltip = (self: uPlot) => {
  const idx = self.cursor.idx;
  if (idx == null || !chartRef.value || !self.data) {
    tooltipVisible.value = false;
    return;
  }

  const tooltip = props.tooltipFormatter?.({ self, data: self.data, idx }) || formatDefaultTooltip(self, idx);
  const hostRect = chartRef.value.getBoundingClientRect();
  const overRect = self.over.getBoundingClientRect();
  const tooltipWidth = tooltipRef.value?.offsetWidth || 190;
  const estimatedTooltipHeight = Math.min(46 + tooltip.series.length * 24, props.height);
  const tooltipHeight = estimatedTooltipHeight;
  const cursorLeft = overRect.left - hostRect.left + (self.cursor.left ?? 0);
  const cursorTop = overRect.top - hostRect.top + (self.cursor.top ?? 0);
  const maxLeft = Math.max(chartRef.value.clientWidth - props.legendWidth - tooltipWidth - 12, 8);
  const maxTop = Math.max(chartRef.value.clientHeight - tooltipHeight - 12, 8);
  const nextLeft = Math.min(cursorLeft + 14, maxLeft);
  const nextTop = Math.min(cursorTop + 14, maxTop);

  tooltipTitle.value = tooltip.title;
  tooltipSeries.value = tooltip.series;
  tooltipStyle.value = {
    transform: `translate(${Math.max(nextLeft, 8)}px, ${Math.max(nextTop, 8)}px)`
  };
  tooltipVisible.value = true;
};

const getNormalizedWheelDelta = (event: WheelEvent, target: HTMLElement) => {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 16;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * target.clientHeight;
  return event.deltaY;
};

const handleTooltipWheel = (event: WheelEvent) => {
  const target = tooltipSeriesListRef.value;
  if (!tooltipVisible.value || !target || target.scrollHeight <= target.clientHeight) return;

  const deltaY = getNormalizedWheelDelta(event, target);
  const maxScrollTop = target.scrollHeight - target.clientHeight;
  const nextScrollTop = Math.min(Math.max(target.scrollTop + deltaY, 0), maxScrollTop);

  if (nextScrollTop === target.scrollTop) return;

  event.preventDefault();
  event.stopPropagation();
  target.scrollTop = nextScrollTop;
};

const getOptions = (): uPlot.Options => ({
  ...props.options,
  width: getPlotWidth(),
  height: props.height,
  hooks: {
    ...props.options.hooks,
    ready: [...(props.options.hooks?.ready || []), syncInitialXRange],
    setCursor: [...(props.options.hooks?.setCursor || []), updateTooltip],
    setScale: [...(props.options.hooks?.setScale || []), updateZoomState]
  }
});

const resizeChart = () => {
  if (!chartInstance || !chartRef.value) return;
  chartInstance.setSize({
    width: getPlotWidth(),
    height: props.height
  });
};

const restoreZoom = () => {
  if (!chartInstance || !initialXRange) return;
  chartInstance.setScale("x", initialXRange);
  chartInstance.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
  isZoomed.value = false;
  tooltipVisible.value = false;
};

const getImageDataUrl = () => {
  if (!chartInstance) return null;

  chartInstance.redraw(false, false);

  const sourceCanvas = chartInstance.ctx.canvas;
  const exportCanvas = document.createElement("canvas");
  const exportContext = exportCanvas.getContext("2d");

  if (!exportContext) return sourceCanvas.toDataURL("image/png");

  exportCanvas.width = sourceCanvas.width;
  exportCanvas.height = sourceCanvas.height;
  exportContext.fillStyle = "#ffffff";
  exportContext.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  exportContext.drawImage(sourceCanvas, 0, 0);

  return exportCanvas.toDataURL("image/png");
};

const destroyChart = () => {
  chartInstance?.destroy();
  chartInstance = null;
  chartReady.value = false;
  isZoomed.value = false;
  tooltipVisible.value = false;
};

const renderChart = async () => {
  if (!chartRef.value || !props.data) {
    destroyChart();
    return;
  }

  await nextTick();
  destroyChart();
  chartInstance = new uPlot(getOptions(), props.data, chartRef.value);
  chartReady.value = true;
};

watch(
  () => [props.data, props.options],
  () => {
    renderChart();
  },
  { deep: true }
);

onMounted(() => {
  resizeObserver = new ResizeObserver(resizeChart);
  if (chartRef.value) {
    resizeObserver.observe(chartRef.value);
    chartRef.value.addEventListener("wheel", handleTooltipWheel, { passive: false });
  }
  renderChart();
});

onActivated(() => {
  resizeChart();
});

onBeforeUnmount(() => {
  chartRef.value?.removeEventListener("wheel", handleTooltipWheel);
  resizeObserver?.disconnect();
  resizeObserver = null;
  initialXRange = null;
  destroyChart();
});

defineExpose({
  getInstance: () => chartInstance,
  getImageDataUrl,
  resize: resizeChart,
  restoreZoom
});
</script>

<style scoped lang="scss">
.common-uplot-chart {
  position: relative;
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
}

.restore-zoom-button {
  position: absolute;
  top: 12px;
  right: calc(var(--common-uplot-legend-width) + var(--common-uplot-legend-gap) + 12px);
  z-index: 4;
}

:deep(.uplot) {
  display: grid;
  grid-template-columns: minmax(320px, 1fr) var(--common-uplot-legend-width);
  gap: 0 var(--common-uplot-legend-gap);
  align-items: start;
  min-width: 320px;
  width: 100% !important;
}

:deep(.u-wrap) {
  grid-column: 1;
}

:deep(.u-legend) {
  grid-column: 2;
  grid-row: 2;
  align-self: start;
  box-sizing: border-box;
  height: var(--common-uplot-height);
  max-height: var(--common-uplot-height);
  margin: 0;
  padding: 8px 10px;
  overflow-y: auto;
  text-align: left;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  background: var(--el-bg-color);
}

:deep(.u-legend.u-inline *) {
  display: revert;
}

:deep(.u-legend.u-inline tr) {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2px;
  margin-right: 0;
  padding: 4px 0;
}

:deep(.u-title) {
  grid-column: 1 / -1;
  color: var(--el-text-color-primary);
}

:deep(.u-legend.u-inline .u-value) {
  width: auto;
  text-align: left;
  color: var(--el-text-color-secondary);
}

:deep(.u-legend.u-inline:not(.u-live) .u-value) {
  display: none;
}

.uplot-tooltip {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 190px;
  max-height: var(--common-uplot-height);
  padding: 10px 12px;
  pointer-events: none;
  overflow: hidden;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  box-shadow: var(--el-box-shadow-light);
}

.tooltip-title {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.tooltip-series-list {
  min-height: 0;
  overflow-y: auto;
}

.tooltip-row {
  display: grid;
  grid-template-columns: 10px 1fr auto;
  gap: 8px;
  align-items: center;
  min-width: 0;
  font-size: 13px;
  line-height: 24px;
}

.tooltip-marker {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.tooltip-label {
  color: var(--el-text-color-regular);
}

.tooltip-value {
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}
</style>
