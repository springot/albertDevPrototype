<template>
  <div ref="chartScrollRef" class="alarm-multiple-y-axis-chart">
    <div class="alarm-multiple-y-axis-chart__inner" :style="chartInnerStyle">
      <ECharts ref="chartRef" :option="option" />
    </div>
  </div>
</template>

<script setup lang="ts" name="AlarmMultipleYAxisLineChart">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from "vue";
import { useDebounceFn } from "@vueuse/core";
import type { ECElementEvent, EChartsType } from "echarts/core";
import dayjs from "dayjs";
import { ECOption } from "@/components/ECharts/config";
import ECharts from "@/components/ECharts/index.vue";
import type { AlarmDataItem } from "../types";

interface Props {
  alarmData: AlarmDataItem[];
  referenceParamCode?: string;
  visibleParamCodes?: string[];
  showYAxisUnit?: boolean;
  mainYAxisRange?: { min: number; max: number } | null;
}

const props = withDefaults(defineProps<Props>(), {
  alarmData: () => [],
  referenceParamCode: "",
  showYAxisUnit: true,
  mainYAxisRange: null
});

const chartRef = ref<InstanceType<typeof ECharts>>();
const chartScrollRef = ref<HTMLDivElement>();
const seriesPalette = ["#5470c6", "#91cc75", "#fac858", "#ee6666", "#73c0de", "#3ba272", "#fc8452", "#9a60b4"];
const defaultAxisLabelColor = "#606266";
const upperLineColor = "#fd0202";
const lowerLineColor = "#ffe00f";
// 图表宽度由绘图区与轴区共同决定；轴数增多时由外层容器横向滚动。
const minPlotWidth = 1040;
const lineWidthRatio = 64;
const minGridLeft = 48;
const yAxisSpace = 44;
const unitNameMaxLength = 8;
const unitNameWidth = 52;

let resolutionMediaQuery: MediaQueryList | null = null;
let boundChart: EChartsType | undefined;
let hoveredParamCode: string | null = null;

const isUpperLine = (paramCode: string) => paramCode.includes("UpperLine");
const isLowerLine = (paramCode: string) => paramCode.includes("LowerLine");
const getTimeValue = (timeStr: string) => dayjs(timeStr).valueOf();
const formatTimeLabel = (value: number | string | Date) => dayjs(value).format("YYYY-MM-DD HH:mm:ss");
const formatValue = (value: number) => Number(value.toFixed(4)).toString();
const formatYAxisLabel = (value: number | string) => `${value}`;
const formatTooltipValue = (value: unknown) => {
  if (Array.isArray(value)) {
    const pointValue = value[1];
    return typeof pointValue === "number" ? formatValue(pointValue) : `${pointValue}`;
  }
  return typeof value === "number" ? formatValue(value) : `${value}`;
};
const formatYAxisName = (unit: string) => {
  const chars = Array.from(unit);
  return chars.length > unitNameMaxLength ? `${chars.slice(0, unitNameMaxLength).join("")}...` : unit;
};

const getSeriesColor = (item: AlarmDataItem, index: number) => {
  // 上下限曲线使用固定颜色，普通参数按数据顺序从调色板取色。
  if (isUpperLine(item.paramCode)) return upperLineColor;
  if (isLowerLine(item.paramCode)) return lowerLineColor;
  return seriesPalette[index % seriesPalette.length];
};

const getSeriesLineType = (paramCode: string) => (isUpperLine(paramCode) || isLowerLine(paramCode) ? "dashed" : "solid");

const referenceItem = computed(() => props.alarmData.find(item => item.paramCode === props.referenceParamCode));
const hasMainAxis = computed(() => Boolean(props.referenceParamCode && referenceItem.value));
// 显示单位时同单位共轴；隐藏单位时每个参数独占一轴。主轴始终排在索引 0。
const axisGroups = computed(() => {
  const groups = new Map<string, { unit: string; items: AlarmDataItem[] }>();
  props.alarmData.forEach((item, index) => {
    const key = props.showYAxisUnit ? `unit:${item.paramUnit}` : `param:${index}`;
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { unit: item.paramUnit, items: [item] });
  });

  const result = Array.from(groups.values());
  if (!result.length) return [{ unit: "", items: [] as AlarmDataItem[] }];
  if (!hasMainAxis.value) return result;

  const mainIndex = result.findIndex(group => group.items.some(item => item.paramCode === props.referenceParamCode));
  const [mainGroup] = result.splice(mainIndex, 1);
  return [mainGroup, ...result];
});
// series 通过索引绑定到所属的 Y 轴，主轴切换后也会重新计算索引。
const paramAxisIndexMap = computed(() => {
  const result = new Map<string, number>();
  axisGroups.value.forEach((group, index) => group.items.forEach(item => result.set(item.paramCode, index)));
  return result;
});
const leftAxisCount = computed(() => (hasMainAxis.value ? Math.max(axisGroups.value.length - 1, 0) : axisGroups.value.length));
const gridLeft = computed(() => Math.max(minGridLeft, leftAxisCount.value * yAxisSpace));
const gridRight = computed(() => (hasMainAxis.value ? yAxisSpace : 32));

const plotWidth = computed(() => {
  return Math.max(minPlotWidth, 720 + props.alarmData.length * lineWidthRatio);
});

const chartWidth = computed(() => {
  return plotWidth.value + gridLeft.value + gridRight.value;
});

const chartInnerStyle = computed<CSSProperties>(() => ({
  width: `${chartWidth.value}px`,
  minWidth: `${chartWidth.value}px`
}));

const paramUnitMap = computed(() => new Map(props.alarmData.map(item => [item.paramName, item.paramUnit])));
const visibleParamCodeSet = computed(() => new Set(props.visibleParamCodes ?? props.alarmData.map(item => item.paramCode)));
// legend 不响应点击，但仍使用 selected 状态展示复选框的筛选结果。
const legendSelected = computed(() => {
  return props.alarmData.reduce<Record<string, boolean>>((selected, item) => {
    selected[item.paramName] = visibleParamCodeSet.value.has(item.paramCode);
    return selected;
  }, {});
});

const tooltipFormatter = (params: unknown) => {
  const paramList = Array.isArray(params) ? params : [params];
  const firstParam = paramList[0] as { value?: unknown; axisValue?: string | number | Date } | undefined;
  const title = firstParam?.axisValue ? formatTimeLabel(firstParam.axisValue) : "";

  const content = paramList
    .map(param => {
      const item = param as { marker?: string; seriesName?: string; value?: unknown };
      const unit = item.seriesName ? paramUnitMap.value.get(item.seriesName) || "" : "";
      return `${item.marker || ""}${item.seriesName || ""}: ${formatTooltipValue(item.value)}${unit ? ` ${unit}` : ""}`;
    })
    .join("<br/>");

  return title ? `${title}<br/>${content}` : content;
};

const createYAxisOptions = (activeParamCode: string | null = null) => {
  const activeItemIndex = props.alarmData.findIndex(item => item.paramCode === activeParamCode);
  const activeColor = activeItemIndex < 0 ? "" : getSeriesColor(props.alarmData[activeItemIndex], activeItemIndex);

  return axisGroups.value.map((group, index) => {
    const isMainAxis = hasMainAxis.value && index === 0;
    const isActive = group.items.some(item => item.paramCode === activeParamCode);
    // 独立轴使用对应折线的颜色；共用轴仅在无单位时继承折线颜色。
    const colorItem = props.showYAxisUnit ? group.items.find(item => !item.paramUnit) : group.items[0];
    const colorItemIndex = colorItem ? props.alarmData.indexOf(colorItem) : -1;
    const baseColor = colorItem ? getSeriesColor(colorItem, colorItemIndex) : defaultAxisLabelColor;
    const color = isActive ? activeColor : baseColor;
    const highlightBackground = isActive ? `${activeColor}26` : "transparent";

    return {
      type: "value" as const,
      name: props.showYAxisUnit ? formatYAxisName(group.unit) : "",
      position: (isMainAxis ? "right" : "left") as "right" | "left",
      offset: hasMainAxis.value ? (index <= 1 ? 0 : (index - 1) * yAxisSpace) : index * yAxisSpace,
      alignTicks: !isMainAxis || !props.mainYAxisRange,
      // 用户输入的范围只应用于右侧主轴，其余轴继续自动缩放。
      min: isMainAxis ? props.mainYAxisRange?.min : undefined,
      max: isMainAxis ? props.mainYAxisRange?.max : undefined,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color,
        fontWeight: isActive ? (700 as const) : (400 as const),
        backgroundColor: highlightBackground,
        borderRadius: 2,
        padding: [2, 3],
        rotate: 0,
        margin: 4,
        formatter: formatYAxisLabel
      },
      nameTextStyle: {
        color,
        fontWeight: isActive ? (700 as const) : (400 as const),
        backgroundColor: highlightBackground,
        align: isMainAxis ? ("left" as const) : ("right" as const),
        width: unitNameWidth,
        overflow: "truncate" as const,
        ellipsis: "...",
        padding: isMainAxis ? [0, 0, 0, 6] : [0, 6, 0, 0]
      },
      splitLine: {
        show: index === 0,
        lineStyle: { type: "dashed" as const, color: "#e5e7eb" }
      }
    };
  });
};

const option = computed<ECOption>(() => ({
  title: {
    text: "多y轴物理参数趋势图",
    textStyle: {
      color: "#333",
      fontSize: 16,
      fontWeight: 600
    }
  },
  color: seriesPalette,
  tooltip: {
    trigger: "axis",
    axisPointer: {
      type: "cross",
      label: {
        backgroundColor: "#6a7985"
      }
    },
    formatter: tooltipFormatter
  },
  legend: {
    top: 32,
    type: "scroll",
    selectedMode: false,
    selected: legendSelected.value,
    data: props.alarmData.map(item => item.paramName),
    textStyle: {
      color: defaultAxisLabelColor
    }
  },
  toolbox: {
    top: 0,
    right: 8,
    feature: {
      saveAsImage: {}
    }
  },
  grid: {
    top: 88,
    left: gridLeft.value,
    right: gridRight.value,
    bottom: 72,
    containLabel: true
  },
  dataZoom: [
    {
      type: "inside",
      xAxisIndex: 0
    },
    {
      type: "slider",
      xAxisIndex: 0,
      height: 24,
      bottom: 18
    }
  ],
  xAxis: {
    type: "time",
    axisLabel: {
      color: defaultAxisLabelColor,
      formatter: formatTimeLabel,
      hideOverlap: true
    },
    axisPointer: {
      label: {
        formatter: params => formatTimeLabel(params.value)
      }
    }
  },
  yAxis: createYAxisOptions(),
  series: props.alarmData.map((item, index) => ({
    name: item.paramName,
    type: "line",
    yAxisIndex: paramAxisIndexMap.value.get(item.paramCode) ?? 0,
    itemStyle: {
      color: getSeriesColor(item, index)
    },
    lineStyle: {
      color: getSeriesColor(item, index),
      type: getSeriesLineType(item.paramCode)
    },
    showSymbol: true,
    symbolSize: 7,
    // ECharts 默认只在数据点派发 series 事件，开启后曲线本身也能触发轴高亮。
    triggerLineEvent: true,
    smooth: true,
    emphasis: {
      focus: "series"
    },
    data: item.dataList
      .slice()
      .sort((prev, next) => getTimeValue(prev.timeStr) - getTimeValue(next.timeStr))
      .map(point => [point.timeStr, point.value])
  }))
}));

const refreshChart = () => {
  nextTick(() => {
    chartRef.value?.draw();
    chartRef.value?.resize();
  });
};

const debouncedRefreshChart = useDebounceFn(refreshChart, 200, { maxWait: 600 });

const setAxisHighlight = (paramCode: string | null) => {
  if (hoveredParamCode === paramCode) return;
  hoveredParamCode = paramCode;
  // 仅更新 Y 轴样式，保留当前折线和时间轴缩放状态。
  boundChart?.setOption({ yAxis: createYAxisOptions(paramCode) });
};

const handleSeriesMouseOver = (event: ECElementEvent) => {
  if (event.componentType !== "series" || typeof event.seriesIndex !== "number") return;
  const item = props.alarmData[event.seriesIndex];
  if (item && visibleParamCodeSet.value.has(item.paramCode)) setAxisHighlight(item.paramCode);
};

const handleChartMouseMove = (event: { target?: unknown }) => {
  // ZRender 空白区域没有 target；移出曲线后恢复轴的默认样式。
  if (!event.target) setAxisHighlight(null);
};

const handleChartGlobalOut = () => setAxisHighlight(null);

const bindChartEvents = () => {
  const instance = chartRef.value?.getInstance();
  if (!instance || instance === boundChart) return;
  boundChart = instance;
  instance.on("mouseover", handleSeriesMouseOver);
  instance.on("mousemove", handleSeriesMouseOver);
  instance.getZr().on("mousemove", handleChartMouseMove);
  instance.getZr().on("globalout", handleChartGlobalOut);
};

const removeResolutionWatcher = () => {
  if (!resolutionMediaQuery) return;
  resolutionMediaQuery.removeEventListener("change", handleResolutionChange);
  resolutionMediaQuery = null;
};

const bindResolutionWatcher = () => {
  removeResolutionWatcher();
  // DPR 变化可能不触发 resize，需要重新监听当前分辨率并刷新画布。
  resolutionMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  resolutionMediaQuery.addEventListener("change", handleResolutionChange);
};

const handleResolutionChange = () => {
  bindResolutionWatcher();
  debouncedRefreshChart();
};

watch(
  () => [props.alarmData, props.referenceParamCode, props.visibleParamCodes, props.showYAxisUnit, props.mainYAxisRange],
  () => {
    hoveredParamCode = null;
    refreshChart();
  },
  { deep: true, flush: "post" }
);

watch(chartWidth, () => {
  refreshChart();
});

onMounted(() => {
  window.addEventListener("resize", debouncedRefreshChart);
  bindResolutionWatcher();
  nextTick(bindChartEvents);
});

onBeforeUnmount(() => {
  boundChart?.off("mouseover", handleSeriesMouseOver);
  boundChart?.off("mousemove", handleSeriesMouseOver);
  boundChart?.getZr().off("mousemove", handleChartMouseMove);
  boundChart?.getZr().off("globalout", handleChartGlobalOut);
  window.removeEventListener("resize", debouncedRefreshChart);
  removeResolutionWatcher();
});
</script>

<style scoped lang="scss">
.alarm-multiple-y-axis-chart {
  width: 100%;
  height: 100%;
  overflow-x: auto;
  overflow-y: hidden;
}

.alarm-multiple-y-axis-chart__inner {
  height: 100%;
}
</style>
