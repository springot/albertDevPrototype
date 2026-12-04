<template>
  <div class="business-curve" :data-report-uplot="curveId">
    <div class="business-curve__filters">
      <label>
        <span>曲线名称</span>
        <Input v-model:value="name" allow-clear placeholder="例如机组功率" @press-enter="search" />
      </label>
      <div class="business-curve__dates">
        <span>日期范围</span>
        <DatePicker.RangePicker
          v-model:value="range"
          :show-time="{ format: 'HH:mm:ss' }"
          :format="CURVE_TIME_FORMAT"
          :placeholder="['开始时间', '结束时间']"
          :locale="zhCN.DatePicker"
          aria-label="日期范围"
        />
      </div>
      <div>
        <label :for="frequencyId">频率</label>
        <Select :id="frequencyId" v-model:value="frequency" :options="CURVE_FREQUENCIES" />
      </div>
      <Button type="primary" :loading="loading" @click="search">查询</Button>
    </div>
    <p v-if="status" class="business-curve__status" :class="{ 'is-error': isError }" role="status">{{ status }}</p>
    <CommonUplotChart
      v-if="chartData"
      :data="chartData"
      :options="chartOptions"
      :height="240"
      :legend-width="112"
      :legend-gap="12"
    />
  </div>
</template>

<script setup lang="ts">
import { Button, DatePicker, Input, Select } from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import dayjs, { type Dayjs } from "dayjs";
import { computed, inject, onMounted, ref, shallowRef, useId } from "vue";
import CommonUplotChart from "@/components/CommonUplotChart/index.vue";
import { queryCurve } from "./api";
import { curveQueriesKey, getCurveChartData, getCurveChartOptions } from "./curveChart";
import { CURVE_FREQUENCIES, CURVE_TIME_FORMAT, type CurveQuery, type CurveResult } from "./model";

const props = defineProps<{ formCreateInject?: { rule?: { _fc_id?: string; name?: string; field?: string } } }>();
// 表单快照用同一个组件 ID 查找查询条件，多张曲线之间可以独立保存。
const curveId = computed(() => {
  const rule = props.formCreateInject?.rule;
  return rule?._fc_id || rule?.name || rule?.field || "";
});
const savedQueries = inject(curveQueriesKey, null);

const now = dayjs().millisecond(0);
const frequencyId = useId();
const name = ref("");
const range = shallowRef<[Dayjs, Dayjs] | null>([now.subtract(1, "day"), now]);
const frequency = ref(3600);
const loading = ref(false);
const isError = ref(false);
const status = ref("可查询机组功率、耗气量的本地示例数据");
const result = shallowRef<CurveResult>();

const chartData = computed(() => (result.value?.series.length ? getCurveChartData(result.value) : null));
const chartOptions = computed(() => getCurveChartOptions(result.value));

function search() {
  if (loading.value) return;
  const keyword = name.value.trim();
  const [start, end] = range.value ?? [];
  if (!keyword || !start || !end || start.unix() >= end.unix()) {
    status.value = !keyword ? "请输入曲线名称" : "请选择有效的日期范围，结束时间须晚于开始时间";
    isError.value = true;
    return;
  }

  return loadCurve({ name: keyword, start: start.unix(), end: end.unix(), frequency: frequency.value });
}

async function loadCurve(query: CurveQuery) {
  loading.value = true;
  isError.value = false;
  status.value = "";
  result.value = undefined;
  try {
    result.value = await queryCurve(query);
    if (!result.value.series.length) status.value = "未查询到匹配的曲线";
    // 记录最近一次查到数据的条件，保存记录时由外层抽屉统一提交。
    else if (savedQueries && curveId.value) savedQueries.value = { ...savedQueries.value, [curveId.value]: query };
  } catch (error) {
    isError.value = true;
    status.value = error instanceof Error ? error.message : "曲线查询失败";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  const query = savedQueries?.value[curveId.value];
  if (!query) return;
  name.value = query.name;
  range.value = [dayjs.unix(query.start), dayjs.unix(query.end)];
  frequency.value = query.frequency;
  void loadCurve(query);
});
</script>

<style scoped lang="scss">
.business-curve {
  min-width: 0;
}

.business-curve__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: end;
}

.business-curve__filters > label,
.business-curve__filters > div {
  display: grid;
  flex: 1 1 128px;
  gap: 4px;
  min-width: 0;
}

.business-curve__filters > .business-curve__dates {
  flex-basis: 340px;
}

.business-curve__status {
  margin: 8px 0 0;
  color: var(--el-text-color-secondary);
}

.business-curve__status.is-error {
  color: var(--el-color-danger);
}
</style>
