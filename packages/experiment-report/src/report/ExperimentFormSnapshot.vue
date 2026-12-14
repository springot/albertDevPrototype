<template>
  <div v-if="snapshot" ref="root" class="experiment-report-form-capture" aria-hidden="true" inert>
    <FormCreate :rule="snapshot.rules" :option="snapshot.options" disabled />
  </div>
</template>

<script setup>
import { nextTick, ref, shallowRef } from "vue";
import { useBusinessFormRenderer } from "../form/experimentFormRuntime";
import { createDefaultExperimentCurveValue } from "../form/experimentSampleData";
import { snapshotForm } from "./experimentFormMarkup.js";

const renderer = useBusinessFormRenderer();
const FormCreate = renderer.$form();
const root = ref();
const snapshot = shallowRef();

function hasCurveData(value) {
  return Boolean(value?.data?.[0]?.length && value.options);
}

// 模板预览阶段直接把未填写数据的曲线组件预填为默认示例曲线，无需异步任务回调。
function fillDefaultCurveSamples(rules, formData) {
  if (!Array.isArray(rules)) return;
  for (const rule of rules) {
    if (!rule || typeof rule !== "object") continue;
    if (rule.type === "experimentUplot") {
      const field = typeof rule.field === "string" ? rule.field : "";
      const existing = (field ? formData[field] : undefined) ?? rule.value;
      if (!hasCurveData(existing)) {
        const sample = createDefaultExperimentCurveValue();
        rule.value = sample;
        if (field) formData[field] = sample;
      }
    }
    if (Array.isArray(rule.children)) fillDefaultCurveSamples(rule.children, formData);
    if (Array.isArray(rule.props?.rule)) fillDefaultCurveSamples(rule.props.rule, formData);
  }
}

async function capture(definition) {
  if (snapshot.value) throw new Error("报告表单快照正在生成");
  const rules = renderer.parseJson(JSON.stringify(definition.rules));
  const [options] = renderer.parseJson(JSON.stringify([definition.options]));
  const formData = { ...options.formData };
  fillDefaultCurveSamples(rules, formData);
  try {
    snapshot.value = {
      rules,
      options: { ...options, submitBtn: false, resetBtn: false, formData }
    };
    await nextTick();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const container = root.value;
    if (!container?.querySelector(".form-create")) throw new Error("自定义表单渲染失败");
    const formName = definition.options.formName;
    const title = typeof formName === "string" && formName.trim() ? formName.trim() : "自定义表单";
    return { title, html: snapshotForm(container) };
  } finally {
    snapshot.value = undefined;
  }
}

defineExpose({ capture });
</script>

<style scoped>
.experiment-report-form-capture {
  position: fixed;
  top: 0;
  left: -10000px;
  width: 720px;
  pointer-events: none;
}
</style>
