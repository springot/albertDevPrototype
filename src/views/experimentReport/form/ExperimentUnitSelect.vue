<template>
  <label class="experiment-unit-select">
    <span>电厂</span>
    <Select
      :value="plantId || undefined"
      :options="experimentPlantOptions"
      :disabled="disabled"
      placeholder="请选择电厂"
      aria-label="电厂"
      @update:value="selectPlant"
    />
  </label>
  <label class="experiment-unit-select">
    <span>机组</span>
    <Select
      :value="unitId || undefined"
      :options="experimentUnitOptions(plantId)"
      :disabled="disabled || !plantId"
      placeholder="请选择机组"
      aria-label="机组"
      @update:value="unitId = String($event)"
    />
  </label>
</template>

<script setup lang="ts">
import { Select } from "ant-design-vue";
import { experimentPlantOptions, experimentUnitOptions } from "./experimentSampleData";

defineProps<{ disabled?: boolean }>();
const plantId = defineModel<string>("plantId", { required: true });
const unitId = defineModel<string>("unitId", { required: true });

function selectPlant(value: unknown) {
  plantId.value = String(value);
  unitId.value = "";
}
</script>

<style scoped>
.experiment-unit-select {
  display: grid;
  gap: 4px;
  min-width: 136px;
}
</style>
