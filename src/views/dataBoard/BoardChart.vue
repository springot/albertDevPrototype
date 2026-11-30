<template>
  <div ref="container" class="board-chart" role="img" :aria-label="label" />
</template>

<script setup lang="ts">
import { nextTick, onActivated, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { init, use, type EChartsType, type EChartsCoreOption } from "echarts/core";
import { BarChart, PieChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent, DataZoomComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { LabelLayout } from "echarts/features";

// 当前页面只注册柱形图、饼图和需要的组件，避免引入其他图表及水球图扩展。
use([BarChart, PieChart, GridComponent, LegendComponent, TooltipComponent, DataZoomComponent, SVGRenderer, LabelLayout]);
const props = defineProps<{ option: EChartsCoreOption; label: string }>();
const container = ref<HTMLDivElement>();
let chart: EChartsType | undefined;
let observer: ResizeObserver | undefined;
let frame = 0;

const resize = () => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (container.value?.clientWidth && container.value.clientHeight) chart?.resize();
  });
};

onMounted(() => {
  chart = init(container.value!, undefined, { renderer: "svg" });
  chart.setOption(props.option);
  // 容器观察同时覆盖侧栏收起、窗口变化和卡片增删后的尺寸变化。
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(resize);
    observer.observe(container.value!);
  }
  window.addEventListener("resize", resize);
});
watch(
  () => props.option,
  option => chart?.setOption(option, { notMerge: true })
);
onActivated(() => void nextTick(resize));
onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("resize", resize);
  cancelAnimationFrame(frame);
  chart?.dispose();
});
</script>

<style scoped>
.board-chart {
  flex: 1;
  width: 100%;
  min-height: 0;
}
</style>
