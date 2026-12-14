<template>
  <div>
    <Form.ItemRest>
      <div class="experiment-query-controls">
        <ExperimentUnitSelect v-model:plant-id="plantId" v-model:unit-id="unitId" :disabled="disabled" />
        <Button type="primary" :disabled="disabled" @click="search">查询参数</Button>
      </div>
    </Form.ItemRest>
    <p v-if="error" class="experiment-query-error" role="alert">{{ error }}</p>
    <template v-if="modelValue">
      <p>{{ experimentUnitLabel(modelValue.query) }}</p>
      <Table
        :columns="modelValue.columns"
        :data-source="modelValue.dataSource"
        :pagination="false"
        row-key="code"
        size="small"
        bordered
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { Button, Form, Table } from "ant-design-vue";
import { ref, watch } from "vue";
import ExperimentUnitSelect from "./ExperimentUnitSelect.vue";
import type { ExperimentParameterValue } from "./experimentFormModel";
import { experimentUnitLabel, queryExperimentParameters } from "./experimentSampleData";

defineProps<{ disabled?: boolean }>();
const modelValue = defineModel<ExperimentParameterValue | null>();
const plantId = ref("");
const unitId = ref("");
const error = ref("");

watch(
  modelValue,
  value => {
    if (!value) return;
    plantId.value = value.query.plantId;
    unitId.value = value.query.unitId;
  },
  { immediate: true }
);

function search() {
  const value = queryExperimentParameters({ plantId: plantId.value, unitId: unitId.value });
  if (!value) {
    error.value = "请选择电厂和机组";
    return;
  }
  error.value = "";
  modelValue.value = value;
}
</script>

<style scoped src="./experimentQueryFields.css"></style>
