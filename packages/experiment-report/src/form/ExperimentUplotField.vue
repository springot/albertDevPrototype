<template>
  <div>
    <Form.ItemRest v-if="!reportSnapshot">
      <div class="experiment-query-controls">
        <ExperimentUnitSelect v-model:plant-id="plantId" v-model:unit-id="unitId" :disabled="disabled" />
        <label class="experiment-curve-period">
          <span>起止时间</span>
          <DatePicker.RangePicker
            v-model:value="range"
            :show-time="{ format: 'HH:mm:ss' }"
            :format="EXPERIMENT_TIME_FORMAT"
            :placeholder="['开始时间', '结束时间']"
            :locale="zhCN.DatePicker"
            :disabled="disabled"
          />
        </label>
        <Button type="primary" :loading="uploading" :disabled="disabled" @click="search">查询曲线</Button>
      </div>
    </Form.ItemRest>
    <p v-if="error" class="experiment-query-error" role="alert">{{ error }}</p>
    <template v-if="reportSnapshot">
      <img v-if="modelValue?.imageUrl" class="experiment-report-uplot-image" alt="uPlot 曲线图" :src="modelValue.imageUrl" />
      <template v-else-if="modelValue">
        <p>{{ experimentUnitLabel(modelValue.query) }} · {{ periodLabel }}</p>
        <ExperimentPlot :value="modelValue" static-view />
      </template>
      <p v-else>未查询曲线数据</p>
    </template>
    <div v-else-if="modelValue" ref="captureAreaRef" class="experiment-curve-capture">
      <p>{{ experimentUnitLabel(modelValue.query) }} · {{ periodLabel }}</p>
      <ExperimentPlot :value="modelValue" @ready="onPlotReady" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { Button, DatePicker, Form } from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import dayjs, { type Dayjs } from "dayjs";
import { toBlob } from "html-to-image";
import { computed, inject, nextTick, ref, shallowRef, watch } from "vue";
import ExperimentPlot from "./ExperimentPlot.vue";
import ExperimentUnitSelect from "./ExperimentUnitSelect.vue";
import { EXPERIMENT_TIME_FORMAT, experimentReportSnapshotKey, type ExperimentCurveValue } from "./experimentFormModel";
import { experimentUnitLabel, queryExperimentCurve } from "./experimentSampleData";

defineProps<{ disabled?: boolean }>();
const modelValue = defineModel<ExperimentCurveValue | null>();
const reportSnapshot = inject(experimentReportSnapshotKey, false);
const captureAreaRef = ref<HTMLElement>();
const plantId = ref("");
const unitId = ref("");
const now = dayjs().millisecond(0);
const range = shallowRef<[Dayjs, Dayjs] | undefined>([now.subtract(1, "day"), now]);
const error = ref("");
const uploading = ref(false);
let captureToken = 0;
let pendingCaptureToken = 0;

watch(
  modelValue,
  value => {
    if (!value) return;
    const query = value.query;
    plantId.value = query.plantId;
    unitId.value = query.unitId;
    range.value = [dayjs.unix(query.start), dayjs.unix(query.end)];
  },
  { immediate: true }
);
const formatTime = (value: number) => dayjs.unix(value).format(EXPERIMENT_TIME_FORMAT);
const periodLabel = computed(() => {
  const query = modelValue.value?.query;
  return query ? `${formatTime(query.start)} 至 ${formatTime(query.end)}` : "";
});

async function captureDomToFile(targetEl: HTMLElement, filename = "uplot-chart.png"): Promise<File | null> {
  const blob = await toBlob(targetEl, {
    backgroundColor: "#ffffff",
    pixelRatio: 2,
    skipFonts: true,
    filter: node => {
      if (node instanceof HTMLElement) {
        return (
          !node.classList.contains("u-over") &&
          !node.classList.contains("u-under") &&
          !node.classList.contains("restore-zoom-button") &&
          !node.classList.contains("uplot-tooltip")
        );
      }
      return true;
    }
  });
  return blob ? new File([blob], filename, { type: "image/png" }) : null;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("读取曲线截图失败"));
    reader.readAsDataURL(file);
  });
}

async function uploadChartFile(file: File): Promise<string> {
  // 接入真实 OSS 上传接口时替换为 FormData 上传并返回服务端图片 URL：
  // const formData = new FormData();
  // formData.append("file", file);
  // const { url } = await uploadApi(formData);
  // return url;
  return fileToDataUrl(file);
}

async function handleUploadChart(token: number) {
  if (!captureAreaRef.value || token !== captureToken) return;
  uploading.value = true;
  try {
    const file = await captureDomToFile(captureAreaRef.value, `uplot-${Date.now()}.png`);
    if (!file || token !== captureToken) return;
    const imageUrl = await uploadChartFile(file);
    if (token !== captureToken || !modelValue.value) return;
    modelValue.value = { ...modelValue.value, imageUrl };
  } catch (cause) {
    if (token === captureToken) {
      error.value = cause instanceof Error ? cause.message : "生成曲线截图失败";
    }
  } finally {
    if (token === captureToken) uploading.value = false;
  }
}

function onPlotReady() {
  if (reportSnapshot || !pendingCaptureToken || pendingCaptureToken !== captureToken) return;
  const token = pendingCaptureToken;
  pendingCaptureToken = 0;
  nextTick(() => {
    requestAnimationFrame(() => {
      void handleUploadChart(token);
    });
  });
}

function search() {
  error.value = "";
  if (!plantId.value || !unitId.value) {
    error.value = "请选择电厂和机组";
    return;
  }
  const [start, end] = range.value ?? [];
  const value =
    start && end && queryExperimentCurve({ plantId: plantId.value, unitId: unitId.value, start: start.unix(), end: end.unix() });
  if (!value) {
    error.value = "请选择有效的时间范围，结束时间须晚于开始时间";
    return;
  }
  captureToken += 1;
  pendingCaptureToken = captureToken;
  modelValue.value = value;
}
</script>

<style scoped src="./experimentQueryFields.css"></style>
