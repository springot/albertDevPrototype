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
  // 用 FormCreate 的解析器恢复规则及函数配置，并让记录值覆盖表单默认值。
  const rules = renderer.parseJson(JSON.stringify(definition.rules));
  const [options] = renderer.parseJson(JSON.stringify([definition.options]));
  snapshot.value = {
    rules,
    options: { ...options, submitBtn: false, resetBtn: false, formData: { ...options.formData, ...values } }
  };
  try {
    // 等离屏表单挂载和布局，再读取已渲染的 DOM。
    await nextTick();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const container = root.value;
    if (!container?.querySelector(".form-create")) throw new Error("自定义表单渲染失败");
    // 曲线数据单独查询并绘成图片，随后与普通表单控件一起转成 HTML。
    const curves = await captureReportCurves(container, curveQueries, showSampleCurves);
    const formName = definition.options.formName;
    const title = typeof formName === "string" && formName.trim() ? formName.trim() : "自定义表单";
    return { title, html: snapshotForm(container, curves) };
  } finally {
    // capture 结束后卸载临时表单，释放实例和子组件。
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
