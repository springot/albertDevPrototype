<template>
  <div class="card content-box luckysheet-pivot-table-page">
    <div :id="containerId" ref="containerRef" class="luckysheet-pivot-table" />
  </div>
</template>

<script setup lang="ts" name="luckysheetPivotTable">
import { nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from "vue";
import "luckysheet/dist/plugins/css/pluginsCss.css";
import "luckysheet/dist/plugins/plugins.css";
import "luckysheet/dist/css/luckysheet.css";
import "luckysheet/dist/assets/iconfont/iconfont.css";
import { getLuckysheetPivotTableData } from "./pivotTableData";

interface LuckysheetChart {
  chart_id: string;
  left?: number;
  top?: number;
}

interface PivotSheetState {
  data?: unknown[][];
  chart?: LuckysheetChart[];
  pivotTable?: {
    pivotTableBoundary?: [number, number];
  };
}

interface LuckysheetInstance {
  create: (options: Record<string, unknown>) => void;
  destroy?: () => void;
  getSheet?: (options: { index: string }) => PivotSheetState | undefined;
  setRangeShow?: (range: { row: [number, number]; column: [number, number] }, options?: { show?: boolean }) => void;
}

const containerId = "luckysheetPivotTable";
const pivotSheetIndex = "historyAlarmPivot";
const chartButtonSelector = "#luckysheet-chart-btn-title";
const detachedLuckysheetSelectors = [
  ".luckysheet-modal-dialog-slider.luckysheet-modal-dialog-slider-pivot",
  ".luckysheet-rightclick-sheet-menu",
  ".luckysheetsheetconfigcolor_sub",
  ".luckysheet-data-pivotTable-selection"
];
const containerRef = ref<HTMLDivElement>();
let luckysheetInstance: LuckysheetInstance | undefined;
let luckysheetLoader: Promise<LuckysheetInstance> | undefined;
let createTask: Promise<void> | undefined;
let pivotPanelObserver: MutationObserver | undefined;
let componentActive = false;
let destroyed = false;

const bindMousewheelPlugin = (jquery: { fn?: Record<string, unknown> }) => {
  if (!jquery.fn || jquery.fn.mousewheel) return;

  jquery.fn.mousewheel = function (handler?: (event: WheelEvent) => void) {
    if (!handler) return this;
    return this.on("wheel", function (event: WheelEvent) {
      handler.call(this, event);
    });
  };
};

const loadLuckysheet = async () => {
  if (!luckysheetLoader) {
    luckysheetLoader = (async () => {
      const jqueryModule = await import("jquery");
      const jquery = jqueryModule.default;
      window.$ = jquery;
      window.jQuery = jquery;
      bindMousewheelPlugin(jquery as { fn?: Record<string, unknown> });

      await import("luckysheet/dist/plugins/js/plugin.js");
      const luckysheetModule = await import("luckysheet/dist/luckysheet.esm.js");
      (window as unknown as { luckysheet: LuckysheetInstance }).luckysheet = luckysheetModule.default;
      return luckysheetModule.default;
    })();
  }
  return luckysheetLoader;
};

const attachPivotPanelToContainer = () => {
  const container = containerRef.value;
  const pivotPanel = document.querySelector<HTMLElement>(".luckysheet-modal-dialog-slider.luckysheet-modal-dialog-slider-pivot");
  if (!container || !pivotPanel) return;

  if (pivotPanel.parentElement !== container) container.appendChild(pivotPanel);
  pivotPanel.classList.add("history-alarm-pivot-panel");
};

const observePivotPanel = () => {
  pivotPanelObserver?.disconnect();
  pivotPanelObserver = new MutationObserver(() => attachPivotPanelToContainer());
  pivotPanelObserver.observe(document.body, { childList: true, subtree: true });
  attachPivotPanelToContainer();
};

const cleanupDetachedLuckysheetDom = () => {
  document.querySelectorAll<HTMLElement>(detachedLuckysheetSelectors.join(",")).forEach(element => element.remove());
};

const waitFor = async <T,>(getValue: () => T | null | undefined, timeout = 30000): Promise<T | undefined> => {
  const startedAt = Date.now();
  while (!destroyed && Date.now() - startedAt < timeout) {
    const value = getValue();
    if (value) return value;
    await new Promise(resolve => window.setTimeout(resolve, 100));
  }
};

const getPivotSheet = (luckysheet: LuckysheetInstance) => luckysheet.getSheet?.({ index: pivotSheetIndex });

const createBuiltinChart = async (luckysheet: LuckysheetInstance) => {
  const sheet = getPivotSheet(luckysheet);
  const previousChartCount = sheet?.chart?.length ?? 0;
  document.querySelector<HTMLElement>(chartButtonSelector)?.click();

  return waitFor(() => {
    const charts = getPivotSheet(luckysheet)?.chart ?? [];
    return charts.length > previousChartCount ? charts[charts.length - 1] : undefined;
  }, 8000);
};

const positionBuiltinChart = (chart: LuckysheetChart, left: number, top: number) => {
  chart.left = left;
  chart.top = top;
  const chartContainer = document.getElementById(`${chart.chart_id}_c`);
  if (!chartContainer) return;
  chartContainer.style.left = `${left}px`;
  chartContainer.style.top = `${top}px`;
};

const switchBuiltinChartType = async (chart: LuckysheetChart, chartAllType: string) => {
  const chartContainer = document.getElementById(`${chart.chart_id}_c`);
  chartContainer?.click();
  chartContainer?.querySelector<HTMLElement>(".luckysheet-modal-controll-update")?.click();

  const chartTypeButton = await waitFor(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".chartSetting .el-button--default.el-button--small")).find(
      button => window.getComputedStyle(button).display !== "none"
    )
  );
  chartTypeButton?.click();

  const chartType = await waitFor(
    () => document.querySelector<HTMLElement>(`.luckysheet-datavisual-quick-list-item[chartalltype="${chartAllType}"]`),
    5000
  );
  chartType?.click();

  const chartSetting = document.querySelector<HTMLElement>(".chartSetting");
  if (chartSetting) chartSetting.style.display = "none";
};

const initializeBuiltinCharts = async (luckysheet: LuckysheetInstance) => {
  const pivotSheet = await waitFor(() => {
    const sheet = getPivotSheet(luckysheet);
    const boundary = sheet?.pivotTable?.pivotTableBoundary;
    return sheet?.data?.length && boundary && boundary[0] > 1 && boundary[1] > 1 ? sheet : undefined;
  });
  if (!pivotSheet || destroyed) return;

  const chartPluginReady = await waitFor(
    () => document.querySelector<HTMLElement>(chartButtonSelector) && document.querySelector<HTMLElement>(".chartSetting")
  );
  if (!chartPluginReady || destroyed) return;

  const boundary = pivotSheet.pivotTable?.pivotTableBoundary ?? [2, 2];
  const lastDataRow = Math.max(boundary[0] - 2, 1);
  const lastDataColumn = Math.max(boundary[1] - 2, 1);
  const chartTop = Math.max(boundary[0] * 20 + 60, 280);
  luckysheet.setRangeShow?.({ row: [0, lastDataRow], column: [0, lastDataColumn] });

  const lineChart = await createBuiltinChart(luckysheet);
  if (!lineChart || destroyed) return;
  positionBuiltinChart(lineChart, 20, chartTop);
  await switchBuiltinChartType(lineChart, "echarts|line|default");

  luckysheet.setRangeShow?.({ row: [0, lastDataRow], column: [0, lastDataColumn] });
  const columnChart = await createBuiltinChart(luckysheet);
  if (!columnChart || destroyed) return;
  positionBuiltinChart(columnChart, 440, chartTop);
  await switchBuiltinChartType(columnChart, "echarts|column|default");
};

const destroyLuckysheet = () => {
  pivotPanelObserver?.disconnect();
  pivotPanelObserver = undefined;
  luckysheetInstance?.destroy?.();
  luckysheetInstance = undefined;
  cleanupDetachedLuckysheetDom();
};

const createLuckysheet = async () => {
  if (!containerRef.value) return;

  const luckysheet = await loadLuckysheet();
  if (!containerRef.value || destroyed) return;

  destroyLuckysheet();
  luckysheetInstance = luckysheet;
  observePivotPanel();

  luckysheet.create({
    container: containerId,
    lang: "zh",
    data: getLuckysheetPivotTableData(),
    plugins: ["chart"],
    forceCalculation: false,
    showinfobar: false,
    showtoolbar: true,
    showsheetbar: true,
    showstatisticBar: true,
    enableAddRow: true,
    enableAddBackTop: true,
    allowCopy: true,
    editMode: false
  });

  void initializeBuiltinCharts(luckysheet);
};

const ensureLuckysheet = () => {
  if (!componentActive || luckysheetInstance || createTask) return;
  createTask = createLuckysheet().finally(() => {
    createTask = undefined;
    if (componentActive && !luckysheetInstance) nextTick(ensureLuckysheet);
  });
};

onMounted(() => {
  componentActive = true;
  destroyed = false;
  nextTick(() => {
    ensureLuckysheet();
  });
});

onActivated(() => {
  componentActive = true;
  destroyed = false;
  nextTick(() => {
    ensureLuckysheet();
  });
});

onDeactivated(() => {
  componentActive = false;
  destroyed = true;
  destroyLuckysheet();
});

onBeforeUnmount(() => {
  componentActive = false;
  destroyed = true;
  destroyLuckysheet();
});
</script>

<style scoped lang="scss">
@import "./index.scss";
</style>
