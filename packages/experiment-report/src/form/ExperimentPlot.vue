<template>
  <div ref="plotRoot" class="experiment-plot" />
</template>

<script setup lang="ts">
import { useResizeObserver } from "@vueuse/core";
import dayjs from "dayjs";
import uPlot from "uplot";
import { onBeforeUnmount, ref, watch } from "vue";
import { EXPERIMENT_TIME_FORMAT, type ExperimentCurveValue } from "./experimentFormModel";
import "uplot/dist/uPlot.min.css";

const props = defineProps<{ value: ExperimentCurveValue; staticView?: boolean }>();
const emit = defineEmits<{ ready: [value: ExperimentCurveValue] }>();
const plotRoot = ref<HTMLDivElement>();
const height = 240;
let chart: uPlot | undefined;

function render() {
  chart?.destroy();
  if (!plotRoot.value) return;
  const value = props.value;
  const { data, options } = value;
  chart = new uPlot(
    {
      ...options,
      width: Math.max(plotRoot.value.clientWidth, 280),
      height,
      cursor: { show: !props.staticView },
      select: { show: !props.staticView, left: 0, top: 0, width: 0, height: 0 },
      legend: { live: false },
      hooks: { ready: [() => emit("ready", value)] },
      axes: [
        {
          space: 80,
          values: (_plot, ticks, _axis, _space, increment) =>
            ticks.map(tick =>
              dayjs.unix(tick).format(increment >= 86400 ? "MM-DD" : increment >= 60 ? "MM-DD HH:mm" : "HH:mm:ss")
            )
        },
        {}
      ],
      series: [
        {
          ...options.series[0],
          value: (_plot, value) => (value == null ? "" : dayjs.unix(value).format(EXPERIMENT_TIME_FORMAT))
        },
        ...options.series.slice(1)
      ]
    },
    data,
    plotRoot.value
  );
}

// 仅在数据、配置或静态视图变化时重建图表，避免回写 imageUrl 导致重复渲染。
watch([plotRoot, () => props.value.data, () => props.value.options, () => props.staticView], render, { flush: "post" });
useResizeObserver(plotRoot, ([entry]) => {
  chart?.setSize({ width: Math.max(Math.floor(entry.contentRect.width), 280), height });
});
onBeforeUnmount(() => chart?.destroy());
</script>

<style scoped>
.experiment-plot {
  min-width: 0;
  overflow-x: auto;
}
</style>
