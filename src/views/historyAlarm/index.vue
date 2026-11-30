<template>
  <div class="table-box history-alarm-page">
    <ProTable :columns="columns" :request-api="getHistoryAlarmList" :tool-button="['refresh', 'setting', 'search']">
      <template #tableHeader>
        <div class="page-heading">
          <span class="page-title">历史报警记录</span>
          <span class="page-summary">共 100 条本地 Mock 数据</span>
        </div>
      </template>
    </ProTable>
  </div>
</template>

<script setup lang="tsx" name="historyAlarm">
import { reactive } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, EnumProps } from "@/components/ProTable/interface";
import {
  alarmStatuses,
  businessTypes,
  getHistoryAlarmList,
  monitorTypes,
  type AlarmStatus,
  type HistoryAlarmRecord
} from "@/api/modules/historyAlarm";

const enumOptions = (values: readonly string[]): EnumProps[] => values.map(value => ({ label: value, value }));
const alarmStatusTagTypes: Record<AlarmStatus, string> = {
  报警中已确认: "warning",
  已消报待确认: "primary",
  消报已确认: "success",
  报警中未确认: "danger"
};

const businessTypeOptions = enumOptions(businessTypes);
const monitorTypeOptions = enumOptions(monitorTypes);
const alarmStatusOptions: EnumProps[] = alarmStatuses.map(value => ({
  label: value,
  value,
  tagType: alarmStatusTagTypes[value]
}));
const shieldStatusOptions: EnumProps[] = [
  { label: "是", value: "是", tagType: "danger" },
  { label: "否", value: "否", tagType: "info" }
];

const columns = reactive<ColumnProps<HistoryAlarmRecord>[]>([
  {
    prop: "monitorParamCode",
    label: "监控参数编码",
    width: 170,
    fixed: "left",
    search: { el: "input", props: { placeholder: "请输入监控参数编码" } }
  },
  {
    prop: "businessType",
    label: "所属业务",
    width: 130,
    enum: businessTypeOptions,
    search: { el: "select", props: { placeholder: "请选择所属业务" } }
  },
  {
    prop: "alarmStatus",
    label: "告警状态",
    width: 140,
    enum: alarmStatusOptions,
    tag: true,
    search: { el: "select", props: { placeholder: "请选择告警状态" } }
  },
  { prop: "clearMethod", label: "消报方式", width: 130 },
  { prop: "shielded", label: "是否屏蔽", width: 100, enum: shieldStatusOptions, tag: true },
  { prop: "systemCode", label: "关联系统", width: 170 },
  { prop: "relatedPlanCode", label: "关联方案编号", width: 160 },
  {
    prop: "monitorType",
    label: "监控类型",
    width: 190,
    enum: monitorTypeOptions,
    search: { el: "select", props: { placeholder: "请选择监控类型", filterable: true } }
  },
  { prop: "startTime", label: "开始时间", width: 180 },
  { prop: "endTime", label: "结束时间", width: 180 }
]);
</script>

<style scoped lang="scss">
.history-alarm-page {
  .page-heading {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 32px;
  }

  .page-title {
    font-size: 18px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .page-summary {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}
</style>
