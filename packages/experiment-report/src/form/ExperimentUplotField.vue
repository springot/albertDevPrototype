<template>
  <div>
    <Form.ItemRest>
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
    <template v-if="plotValue">
      <p>{{ experimentUnitLabel(plotValue.query) }} · {{ periodLabel }}</p>
      <ExperimentPlot :value="plotValue" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { Button, DatePicker, Form } from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import dayjs, { type Dayjs } from "dayjs";
import { computed, ref, shallowRef, watch } from "vue";
import ExperimentPlot from "./ExperimentPlot.vue";
import ExperimentUnitSelect from "./ExperimentUnitSelect.vue";
import { EXPERIMENT_TIME_FORMAT, type ExperimentCurveValue } from "./experimentFormModel";
import { experimentUnitLabel, queryExperimentCurve } from "./experimentSampleData";

type CurveFieldValue = Pick<ExperimentCurveValue, "query"> & Partial<ExperimentCurveValue>;

defineProps<{ disabled?: boolean }>();
const modelValue = defineModel<CurveFieldValue | null>();
const plantId = ref("");
const unitId = ref("");
const now = dayjs().millisecond(0);
const range = shallowRef<[Dayjs, Dayjs] | undefined>([now.subtract(1, "day"), now]);
const error = ref("");

function hasCurveData(value: CurveFieldValue | null | undefined): value is ExperimentCurveValue {
  return Boolean(value?.data?.[0]?.length && value.options);
}

const plotValue = computed(() => (hasCurveData(modelValue.value) ? modelValue.value : undefined));

watch(
  modelValue,
  async (value, _previous, onCleanup) => {
    const query = value?.query;
    if (query) {
      plantId.value = query.plantId;
      unitId.value = query.unitId;
      range.value = [dayjs.unix(query.start), dayjs.unix(query.end)];
    }
    if (!query || hasCurveData(value)) return;

    let active = true;
    onCleanup(() => (active = false));
    try {
      const result = await queryExperimentCurve(query);
      if (!active) return;
      if (hasCurveData(result)) modelValue.value = result;
      else error.value = "未查询到曲线数据";
    } catch (cause) {
      if (active) error.value = cause instanceof Error ? cause.message : "查询曲线失败";
    }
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
  const [start, end] = range.value ?? [];
  if (!plantId.value || !unitId.value) {
    error.value = "请选择电厂和机组";
  } else if (!start || !end || start.unix() >= end.unix()) {
    error.value = "请选择有效的时间范围，结束时间须晚于开始时间";
  } else {
    modelValue.value = { query: { plantId: plantId.value, unitId: unitId.value, start: start.unix(), end: end.unix() } };
  }
}
</script>

<style scoped src="./experimentQueryFields.css"></style>
