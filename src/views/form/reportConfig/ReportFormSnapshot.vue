<template>
  <div v-if="snapshot" ref="root" class="report-form-capture" aria-hidden="true" inert>
    <FormCreate :rule="snapshot.rules" :option="snapshot.options" disabled />
  </div>
</template>

<script setup>
import { nextTick, ref, shallowRef } from "vue";
import { useBusinessFormRenderer } from "@/views/form/customForm/designer";
import { captureReportCurves } from "./curveImage.js";
import { snapshotForm } from "./formSnapshot.js";

const renderer = useBusinessFormRenderer();
const FormCreate = renderer.$form();
const root = ref();
const snapshot = shallowRef();

async function capture(definition, { values, curveQueries, showSampleCurves = true } = {}) {
  const rules = renderer.parseJson(JSON.stringify(definition.rules));
  const [options] = renderer.parseJson(JSON.stringify([definition.options]));
  snapshot.value = {
    rules,
    options: { ...options, submitBtn: false, resetBtn: false, formData: { ...options.formData, ...values } }
  };
  try {
    await nextTick();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const container = root.value;
    if (!container?.querySelector(".form-create")) throw new Error("自定义表单渲染失败");
    const curves = await captureReportCurves(container, curveQueries, showSampleCurves);
    const formName = definition.options.formName;
    const title = typeof formName === "string" && formName.trim() ? formName.trim() : "自定义表单";
    return { title, html: snapshotForm(container, curves) };
  } finally {
    snapshot.value = undefined;
  }
}

defineExpose({ capture });
</script>

<style scoped>
.report-form-capture {
  position: fixed;
  top: 0;
  left: -10000px;
  width: 720px;
  pointer-events: none;
}
</style>
