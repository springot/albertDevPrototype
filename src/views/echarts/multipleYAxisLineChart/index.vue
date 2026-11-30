<template>
  <div class="card content-box multiple-y-axis-line-chart">
    <div class="multiple-y-axis-line-chart__toolbar">
      <div class="multiple-y-axis-line-chart__reference">
        <el-select
          v-model="selectedParamCode"
          class="multiple-y-axis-line-chart__select"
          placeholder="选择paramCode"
          clearable
          @clear="clearReferenceParamCode"
        >
          <el-option v-for="item in paramCodeOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-button type="primary" :disabled="!selectedParamCode" @click="openReferenceDialog"> 设为参考坐标系 </el-button>
      </div>
      <el-checkbox-group v-model="checkedParamCodes" class="multiple-y-axis-line-chart__checkbox-group">
        <el-checkbox v-for="item in paramCodeOptions" :key="item.value" :value="item.value">
          {{ item.label }}
        </el-checkbox>
      </el-checkbox-group>
    </div>
    <div class="multiple-y-axis-line-chart__body">
      <AlarmMultipleYAxisLineChart
        :alarm-data="alarmData"
        :reference-param-code="referenceParamCode"
        :visible-param-codes="checkedParamCodes"
        :show-y-axis-unit="showYAxisUnit"
        :main-y-axis-range="mainYAxisRange"
      />
    </div>
    <el-dialog v-model="referenceDialogVisible" title="设置参考坐标系" width="460px" append-to-body>
      <el-form label-width="120px">
        <el-form-item label="参考参数">
          {{ selectedParamCode }}
        </el-form-item>
        <el-form-item label="是否显示Y轴单位">
          <el-radio-group v-model="draftShowYAxisUnit">
            <el-radio :value="true">是</el-radio>
            <el-radio :value="false">否</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="Y轴值范围" :error="rangeError">
          <div class="multiple-y-axis-line-chart__range">
            <el-input-number v-model="draftYAxisMin" :controls="false" placeholder="最小值" />
            <span>至</span>
            <el-input-number v-model="draftYAxisMax" :controls="false" placeholder="最大值" />
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="referenceDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="applyReferenceSettings">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts" name="multipleYAxisLineChart">
import { computed, ref } from "vue";
import AlarmMultipleYAxisLineChart from "./components/AlarmMultipleYAxisLineChart.vue";
import type { AlarmDataItem } from "./types";

// 页面演示数据；接入接口时保持每个参数包含单位和时序采样点的结构即可。
const alarmData: AlarmDataItem[] = [
  {
    paramCode: "U1_A1265",
    paramName: "U1_A1265",
    paramUnit: "m/s",
    dataList: [
      {
        timeStr: "2026-06-10 16:15:12",
        value: 7.343554
      },
      {
        timeStr: "2026-06-10 17:23:16",
        value: 8.546774
      }
    ]
  },
  {
    paramCode: "U2_A1266",
    paramName: "U2_A1266",
    paramUnit: "m/s",
    dataList: [
      {
        timeStr: "2026-06-10 14:33:21",
        value: 9.343554
      },
      {
        timeStr: "2026-06-10 15:43:37",
        value: 5.546774
      }
    ]
  },
  {
    paramCode: "U1_A11117",
    paramName: "U1_A11117",
    paramUnit: "kPa(d)",
    dataList: [
      {
        timeStr: "2026-06-10 16:47:37",
        value: 127.34321
      },
      {
        timeStr: "2026-06-10 17:29:39",
        value: 138.54463
      }
    ]
  },
  {
    paramCode: "U2_A11117",
    paramName: "U2_A11117",
    paramUnit: "kPa(d)",
    dataList: [
      {
        timeStr: "2026-06-10 17:51:35",
        value: 227.34321
      },
      {
        timeStr: "2026-06-10 18:32:15",
        value: 238.54463
      }
    ]
  },
  {
    paramCode: "U3_A11118",
    paramName: "U3_A11118",
    paramUnit: "kg/m",
    dataList: [
      {
        timeStr: "2026-06-10 17:34:22",
        value: 1001.2345
      },
      {
        timeStr: "2026-06-10 18:46:26",
        value: 934.657
      }
    ]
  },
  {
    paramCode: "NoUnit_111",
    paramName: "NoUnit_111",
    paramUnit: "",
    dataList: [
      {
        timeStr: "2026-06-10 17:34:22",
        value: 88.2345
      },
      {
        timeStr: "2026-06-10 18:46:26",
        value: 99.657
      }
    ]
  },
  {
    paramCode: "Speed_UpperLine",
    paramName: "Speed_UpperLine",
    paramUnit: "m/s",
    dataList: [
      {
        timeStr: "2026-06-10 14:33:21",
        value: 10
      },
      {
        timeStr: "2026-06-10 18:46:26",
        value: 10
      }
    ]
  },
  {
    paramCode: "Speed_LowerLine",
    paramName: "Speed_LowerLine",
    paramUnit: "m/s",
    dataList: [
      {
        timeStr: "2026-06-10 14:33:21",
        value: 5
      },
      {
        timeStr: "2026-06-10 18:46:26",
        value: 5
      }
    ]
  }
];

// 下拉框是待确认的选择，referenceParamCode 才是当前图表实际使用的主轴参数。
const selectedParamCode = ref(alarmData[0]?.paramCode ?? "");
const referenceParamCode = ref(selectedParamCode.value);
const checkedParamCodes = ref(alarmData.map(item => item.paramCode));
const showYAxisUnit = ref(true);
const mainYAxisRange = ref<{ min: number; max: number } | null>(null);
const referenceDialogVisible = ref(false);
// 弹窗先编辑草稿，点击取消不会改变图表配置。
const draftShowYAxisUnit = ref(true);
const draftYAxisMin = ref<number | undefined>();
const draftYAxisMax = ref<number | undefined>();
const rangeError = ref("");

const paramCodeOptions = computed(() => {
  return alarmData.map(item => ({
    label: item.paramCode,
    value: item.paramCode
  }));
});

const openReferenceDialog = () => {
  draftShowYAxisUnit.value = showYAxisUnit.value;
  draftYAxisMin.value = mainYAxisRange.value?.min;
  draftYAxisMax.value = mainYAxisRange.value?.max;
  rangeError.value = "";
  referenceDialogVisible.value = true;
};

const applyReferenceSettings = () => {
  // 最大值和最小值须同时填写，留空则交由 ECharts 自动计算主轴范围。
  const hasMin = typeof draftYAxisMin.value === "number" && Number.isFinite(draftYAxisMin.value);
  const hasMax = typeof draftYAxisMax.value === "number" && Number.isFinite(draftYAxisMax.value);
  if (hasMin !== hasMax) {
    rangeError.value = "请同时填写最小值和最大值";
    return;
  }
  if (hasMin && hasMax && draftYAxisMin.value! >= draftYAxisMax.value!) {
    rangeError.value = "最大值必须大于最小值";
    return;
  }

  rangeError.value = "";
  showYAxisUnit.value = draftShowYAxisUnit.value;
  mainYAxisRange.value = hasMin && hasMax ? { min: draftYAxisMin.value!, max: draftYAxisMax.value! } : null;
  referenceParamCode.value = selectedParamCode.value;
  referenceDialogVisible.value = false;
};
const clearReferenceParamCode = () => {
  referenceParamCode.value = "";
};
</script>

<style scoped lang="scss">
@import "./index.scss";
</style>
