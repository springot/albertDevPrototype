<template>
  <div class="card content-box uplot-page">
    <div class="uplot-toolbar">
      <div>
        <h3>{{ curveData.curveName }}</h3>
        <p>{{ chartStatus }}</p>
      </div>
      <div class="uplot-toolbar-actions">
        <el-tag v-if="pointCount" effect="plain">
          {{ pointCount.toLocaleString() }} points / {{ totalSeriesCount }} series
        </el-tag>
        <el-button type="primary" plain :icon="Printer" :disabled="!chartData" @click="handlePrint">打印</el-button>
        <el-button type="primary" :icon="Download" :disabled="!chartData" @click="handleSaveImage">保存图片</el-button>
      </div>
    </div>
    <CommonUplotChart ref="uplotChartRef" :data="chartData" :options="chartOptions" :tooltip-formatter="formatTooltip" />
  </div>
</template>

<script setup lang="ts" name="uplotChart">
import { computed, onMounted, ref } from "vue";
import dayjs from "dayjs";
import { ElMessage } from "element-plus";
import { Download, Printer } from "@element-plus/icons-vue";
import type uPlot from "uplot";
import CommonUplotChart from "@/components/CommonUplotChart/index.vue";
import type { CommonUplotTooltipItem } from "@/components/CommonUplotChart/index.vue";

type CurvePoint = {
  timeStr: string;
  value: number | string | null;
};

type CurveSeries = {
  paramCode: string;
  paramName: string;
  dataList: CurvePoint[];
};

type CurveResponse = {
  curveName: string;
  mainSeries: CurveSeries[];
  mainThresholdLower: number;
  mainThresholdUpper: number;
  mainUnit: string;
  secondarySeries: CurveSeries[];
  secondaryThresholdLower: number;
  secondaryThresholdUpper: number;
  secondaryUnit: string;
};

type SeriesAxis = "main" | "secondary";

type CurveSeriesMeta = {
  label: string;
  color: string;
  axis: SeriesAxis;
  unit: string;
};

type CommonUplotChartExpose = {
  getImageDataUrl: () => string | null;
};

const chartStatus = ref("Loading curve data...");
const chartData = ref<uPlot.AlignedData | null>(null);
const uplotChartRef = ref<CommonUplotChartExpose | null>(null);
const seriesMetas = ref<CurveSeriesMeta[]>([]);
const timeLabels = ref<string[]>([]);
const pointCount = ref(0);

const seriesPalette = [
  "#e53935",
  "#1e88e5",
  "#43a047",
  "#fb8c00",
  "#8e24aa",
  "#00acc1",
  "#6d4c41",
  "#3949ab",
  "#7cb342",
  "#d81b60",
  "#00897b",
  "#f4511e",
  "#5e35b1",
  "#039be5",
  "#c0ca33",
  "#546e7a",
  "#c2185b",
  "#7e57c2",
  "#0097a7",
  "#ef6c00"
];

const curveData: CurveResponse = {
  curveName: "机组功率和耗气量关系的曲线",
  mainSeries: [
    {
      paramCode: "1VVP005MD",
      paramName: "1VVP005MD参数",
      dataList: [
        {
          timeStr: "2026-06-02 11:44:34",
          value: 5.08412031555176
        },
        {
          timeStr: "2026-06-02 11:29:06",
          value: 6.08412031555176
        }
      ]
    },
    {
      paramCode: "1VVP007MD",
      paramName: "1VVP007MD参数",
      dataList: [
        {
          timeStr: "2026-06-02 11:44:34",
          value: 5.08412031555176
        },
        {
          timeStr: "2026-06-02 11:29:06",
          value: 6.08412031555176
        }
      ]
    }
  ],
  mainThresholdLower: 1,
  mainThresholdUpper: 11,
  mainUnit: "MW",
  secondarySeries: [
    {
      paramCode: "1VVP006SB",
      paramName: "1VVP006SB参数",
      dataList: [
        {
          timeStr: "2026-06-02 11:53:04",
          value: 31.08412031555176
        },
        {
          timeStr: "2026-06-02 12:50:46",
          value: 56.08412031555176
        }
      ]
    },
    {
      paramCode: "1VVP009SB",
      paramName: "1VVP009SB参数",
      dataList: [
        {
          timeStr: "2026-06-02 11:53:04",
          value: 120.08412031555176
        },
        {
          timeStr: "2026-06-02 12:50:46",
          value: 201.08412031555176
        }
      ]
    }
  ],
  secondaryThresholdLower: 20,
  secondaryThresholdUpper: 210,
  secondaryUnit: "kg/h"
};

const totalSeriesCount = computed(() => seriesMetas.value.length);

const getSeriesColor = (seriesIdx: number) => seriesPalette[seriesIdx % seriesPalette.length];

const normalizeNumber = (val: number | string | null | undefined) => {
  if (val == null) return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;

  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

const formatNumber = (val: number | string | null | undefined) => {
  const num = normalizeNumber(val);
  if (num == null) return "";
  return Number.isInteger(num) ? `${num}` : `${+num.toFixed(2)}`;
};

const formatValue = (val: number | string | null | undefined, unit: string) => {
  const value = formatNumber(val);
  return value ? `${value} ${unit}` : "";
};

const formatTimeLabel = (val: number | null) => {
  if (val == null) return "";
  return timeLabels.value[Math.round(val)] || "";
};

const formatXAxisValues = (_self: uPlot, vals: number[], _axisIdx: number, foundSpace: number) => {
  const minLabelSpace = 110;
  const step = Math.max(Math.ceil(minLabelSpace / Math.max(foundSpace, 1)), 1);

  return vals.map((val, index) => {
    const shouldShow = index === 0 || index === vals.length - 1 || index % step === 0;
    return shouldShow ? formatTimeLabel(val) : null;
  });
};

const getSortedTimeLabels = (response: CurveResponse) => {
  const labels = new Set<string>();

  [...response.mainSeries, ...response.secondarySeries].forEach(series => {
    series.dataList.forEach(point => labels.add(point.timeStr));
  });

  return Array.from(labels).sort();
};

const buildSeriesValues = (series: CurveSeries, labels: string[]) => {
  const valueMap = new Map(series.dataList.map(point => [point.timeStr, point.value]));
  return labels.map(label => normalizeNumber(valueMap.get(label)) ?? null);
};

const buildChartPayload = (response: CurveResponse) => {
  const labels = getSortedTimeLabels(response);
  const allSeries = [
    ...response.mainSeries.map(series => ({ series, axis: "main" as const, unit: response.mainUnit })),
    ...response.secondarySeries.map(series => ({ series, axis: "secondary" as const, unit: response.secondaryUnit }))
  ];

  seriesMetas.value = allSeries.map(({ series, axis, unit }, index) => ({
    label: `${series.paramName}（${series.paramCode}）`,
    color: getSeriesColor(index),
    axis,
    unit
  }));

  timeLabels.value = labels;
  pointCount.value = labels.length;
  chartData.value = [
    labels.map((_, index) => index),
    ...allSeries.map(({ series }) => buildSeriesValues(series, labels))
  ] as uPlot.AlignedData;
};

const chartOptions = computed<Omit<uPlot.Options, "width" | "height" | "hooks">>(() => ({
  title: curveData.curveName,
  legend: {
    live: false
  },
  scales: {
    x: {
      distr: 2
    },
    main: {
      range: () => [curveData.mainThresholdLower, curveData.mainThresholdUpper]
    },
    secondary: {
      range: () => [curveData.secondaryThresholdLower, curveData.secondaryThresholdUpper]
    }
  },
  series: [
    {},
    ...seriesMetas.value.map(meta => ({
      label: meta.label,
      scale: meta.axis,
      spanGaps: true,
      value: (_self: uPlot, val: number | null) => formatValue(val, meta.unit),
      stroke: meta.color,
      width: 1 / devicePixelRatio
    }))
  ],
  axes: [
    {
      size: 112,
      gap: 8,
      space: 120,
      rotate: 45,
      values: formatXAxisValues
    },
    {
      scale: "main",
      label: curveData.mainUnit,
      size: 56,
      labelSize: 36,
      labelGap: 8,
      values: (_self, vals) => vals.map(val => formatNumber(val))
    },
    {
      side: 1,
      scale: "secondary",
      label: curveData.secondaryUnit,
      size: 58,
      labelSize: 44,
      labelGap: 8,
      values: (_self, vals) => vals.map(val => formatNumber(val)),
      grid: { show: false }
    }
  ]
}));

const formatTooltip = ({ data, idx }: { data: uPlot.AlignedData; idx: number }) => {
  const series: CommonUplotTooltipItem[] = seriesMetas.value.map((meta, metaIdx) => {
    const value = data[metaIdx + 1][idx] as number | null;

    return {
      label: meta.label,
      value: formatValue(value, meta.unit),
      color: meta.color
    };
  });

  return {
    title: timeLabels.value[idx] || "",
    series
  };
};

const getChartImageDataUrl = () => {
  const imageDataUrl = uplotChartRef.value?.getImageDataUrl();

  if (!imageDataUrl) {
    ElMessage.warning("曲线图尚未渲染完成，请稍后再试");
    return null;
  }

  return imageDataUrl;
};

const getImageFileName = () => {
  const safeCurveName = curveData.curveName.replace(/[\\/:*?"<>|]/g, "_");
  return `${safeCurveName}-${dayjs().format("YYYYMMDD-HHmmss")}.png`;
};

const handleSaveImage = () => {
  const imageDataUrl = getChartImageDataUrl();
  if (!imageDataUrl) return;

  const downloadLink = document.createElement("a");
  downloadLink.href = imageDataUrl;
  downloadLink.download = getImageFileName();
  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
};

const handlePrint = () => {
  const imageDataUrl = getChartImageDataUrl();
  if (!imageDataUrl) return;

  const printWindow = window.open("about:blank", "_blank", "width=1200,height=800");

  if (!printWindow) {
    ElMessage.warning("浏览器阻止了打印预览窗口，请允许弹窗后重试");
    return;
  }

  const printDocument = printWindow.document;
  const style = printDocument.createElement("style");
  const title = printDocument.createElement("title");
  const image = printDocument.createElement("img");

  title.textContent = curveData.curveName;
  style.textContent = `
    @page {
      margin: 16mm;
    }

    body {
      margin: 0;
      background: #ffffff;
    }

    img {
      display: block;
      width: 100%;
      max-width: 100%;
      height: auto;
    }
  `;
  image.src = imageDataUrl;
  image.alt = curveData.curveName;
  image.onload = () => {
    printWindow.focus();
    printWindow.print();
  };

  printDocument.head.append(title, style);
  printDocument.body.append(image);
};

const loadData = async () => {
  chartStatus.value = "Loading curve data...";
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  buildChartPayload(curveData);
  chartStatus.value = `Done! ${curveData.mainSeries.length} main series and ${curveData.secondarySeries.length} secondary series rendered.`;
};

onMounted(() => {
  loadData().catch(() => {
    chartStatus.value = "Curve data rendering failed.";
  });
});
</script>

<style scoped lang="scss">
.uplot-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
}

.uplot-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;

  h3 {
    margin: 0 0 6px;
    font-size: 18px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  p {
    margin: 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.uplot-toolbar-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
