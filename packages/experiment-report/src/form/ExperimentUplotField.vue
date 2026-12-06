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
        <Button type="primary" :disabled="disabled" @click="search">查询曲线</Button>
      </div>
    </Form.ItemRest>
    <p v-if="error" class="experiment-query-error" role="alert">{{ error }}</p>
    <template v-if="modelValue">
      <p>{{ experimentUnitLabel(modelValue.query) }} · {{ periodLabel }}</p>
      <ExperimentPlot :value="modelValue" :static-view="reportSnapshot" />
    </template>
    <p v-else-if="reportSnapshot">未查询曲线数据</p>
  </div>
</template>

<script setup lang="ts">
import { Button, DatePicker, Form } from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import dayjs, { type Dayjs } from "dayjs";
import { computed, inject, ref, shallowRef, watch } from "vue";
import ExperimentPlot from "./ExperimentPlot.vue";
import ExperimentUnitSelect from "./ExperimentUnitSelect.vue";
import { EXPERIMENT_TIME_FORMAT, experimentReportSnapshotKey, type ExperimentCurveValue } from "./experimentFormModel";
import { experimentUnitLabel, queryExperimentCurve } from "./experimentSampleData";

defineProps<{ disabled?: boolean }>();
const modelValue = defineModel<ExperimentCurveValue | null>();
const reportSnapshot = inject(experimentReportSnapshotKey, false);
const plantId = ref("");
const unitId = ref("");
const now = dayjs().millisecond(0);
const range = shallowRef<[Dayjs, Dayjs] | undefined>([now.subtract(1, "day"), now]);
const error = ref("");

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
  modelValue.value = value;
}
</script>

<style scoped src="./experimentQueryFields.css"></style>
