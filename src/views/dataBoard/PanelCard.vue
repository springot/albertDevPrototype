<template>
  <article class="panel-card" :data-panel-type="config.type">
    <header class="panel-card__header">
      <div class="panel-title">
        <button
          type="button"
          class="panel-drag-handle"
          :aria-label="`移动${option.label}`"
          title="拖动排序，也可按方向键移动"
          @keydown.left.prevent="$emit('move', -1)"
          @keydown.up.prevent="$emit('move', -1)"
          @keydown.right.prevent="$emit('move', 1)"
          @keydown.down.prevent="$emit('move', 1)"
        >
          <el-icon><Rank /></el-icon>
        </button>
        <span class="panel-symbol" :class="`panel-symbol--${option.kind}`">
          <el-icon><component :is="icon" /></el-icon>
        </span>
        <h3>{{ config.response.diagramDesc || option.label }}</h3>
      </div>
      <button class="panel-close" :aria-label="`关闭${option.label}`" @click="$emit('close')">
        <el-icon><Close /></el-icon>
      </button>
    </header>
    <div class="panel-filter">
      <span>{{ config.response.startTime }} 至 {{ config.response.endTime }}</span>
      <span v-if="option.people">负责人：{{ config.request.peopleList.join("、") || "全部人员" }}</span>
      <span v-else>{{ report.counts.map(status => status.label).join(" / ") }}</span>
    </div>
    <div v-if="option.chart === 'stats'" class="stat-content">
      <div class="stat-total">
        <span>{{ noun }}总数</span>
        <strong>{{ report.total }}</strong>
        <span>个{{ noun }}</span>
      </div>
      <div class="stat-breakdown">
        <div v-for="status in report.counts" :key="status.value" class="stat-item">
          <span><i :style="{ backgroundColor: status.color }" />{{ status.label }}</span>
          <strong>{{ status.count }}</strong>
        </div>
      </div>
    </div>
    <el-empty v-else-if="!report.total" description="所选条件下暂无数据" :image-size="82" class="panel-empty" />
    <BoardChart v-else :option="chartOption" :label="`${option.label}，共 ${report.total} 个${noun}`" />
    <footer class="panel-footnote">
      {{ option.chart === "stats" ? "统计所选状态" : `共 ${report.total} 个${noun}` }} · 北京时间
    </footer>
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Close, DataAnalysis, Histogram, PieChart, Rank } from "@element-plus/icons-vue";
import type { EChartsCoreOption } from "echarts/core";
import BoardChart from "./BoardChart.vue";
import { getPanelData, getPanelOption, type PanelConfig } from "./model";

const props = defineProps<{ config: PanelConfig }>();
defineEmits<{ close: []; move: [offset: -1 | 1] }>();
const option = computed(() => getPanelOption(props.config.type));
const noun = computed(() => (option.value.kind === "plan" ? "计划" : "任务"));
const icon = computed(() =>
  option.value.chart === "stats" ? DataAnalysis : option.value.chart === "bar" ? Histogram : PieChart
);
const report = computed(() => getPanelData(props.config.response));

const chartOption = computed<EChartsCoreOption>(() => {
  const data = report.value;
  const textColor = "#8491a5";
  if (option.value.chart === "pie") {
    return {
      animation: false,
      tooltip: {
        trigger: "item",
        renderMode: "richText",
        formatter: (params: unknown) => {
          const item = data.counts[(params as { dataIndex: number }).dataIndex];
          return item ? `${item.label}：${item.count}（${item.percentage}%）` : "";
        }
      },
      legend: { bottom: 8, icon: "circle", itemWidth: 9, itemHeight: 9, textStyle: { color: textColor } },
      series: [
        {
          type: "pie",
          radius: "65%",
          center: ["50%", "44%"],
          data: data.counts.map(status => ({
            name: status.label,
            value: status.count,
            percentage: status.percentage,
            itemStyle: { color: status.color }
          })),
          // 不使用 ECharts 的 {d}，避免图表库按 count 再算一遍占比。
          label: {
            formatter: (params: { dataIndex: number }) => {
              const item = data.counts[params.dataIndex];
              return `${item.label}\n${item.percentage}%`;
            },
            color: textColor,
            fontSize: 12
          },
          labelLine: { length: 12, length2: 8 },
          emphasis: { scaleSize: 5 },
          avoidLabelOverlap: true
        }
      ]
    };
  }
  const zoom = data.categories.length > 12;
  // 时间轴默认覆盖完整范围，右侧滑块停在最后一个时间分组。
  const zoomRange = option.value.people ? { startValue: 0, endValue: 11 } : { start: 0, end: 100 };
  return {
    animation: false,
    tooltip: {
      trigger: "axis",
      renderMode: "richText",
      axisPointer: { type: "shadow" },
      confine: true,
      formatter: (params: unknown) => {
        const items = (Array.isArray(params) ? params : [params]) as { dataIndex: number; seriesIndex: number }[];
        const group = props.config.response.categories[items[0]?.dataIndex];
        if (!group) return "";
        // 使用当前分组的占比和 total，不能用顶层汇总占比替代。
        const lines = items.map(item => {
          const status = data.series[item.seriesIndex];
          const point = status.values[item.dataIndex];
          return `${status.label}：${point.value}（${point.percentage}%）`;
        });
        return [`${group.category} · 合计 ${group.total}`, ...lines].join("\n");
      }
    },
    legend: { top: 8, right: 10, icon: "circle", itemWidth: 9, itemHeight: 9, textStyle: { color: textColor } },
    grid: { top: 52, left: 20, right: 28, bottom: zoom ? 66 : 40, containLabel: true },
    xAxis: {
      type: "category",
      data: data.categories,
      name: option.value.people ? `${noun.value}负责人` : "时间",
      nameLocation: "middle",
      nameGap: 31,
      nameTextStyle: { color: textColor },
      axisLine: { lineStyle: { color: "#dce2eb" } },
      axisTick: { show: false },
      axisLabel: { color: textColor, hideOverlap: true, width: 100, overflow: "truncate" }
    },
    yAxis: {
      type: "value",
      name: `${noun.value}数`,
      minInterval: 1,
      nameTextStyle: { color: textColor },
      axisLabel: { color: textColor },
      splitLine: { lineStyle: { type: "dashed", color: "#e8edf5" } }
    },
    dataZoom: zoom ? [{ type: "slider", height: 16, bottom: 10, ...zoomRange }] : [],
    series: data.series.map(status => ({
      name: status.label,
      type: "bar",
      stack: "status",
      barMaxWidth: 34,
      itemStyle: { color: status.color },
      emphasis: { focus: "series" },
      data: status.values
    }))
  };
});
</script>
