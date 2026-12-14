<template>
  <div v-if="snapshot" ref="root" class="experiment-report-form-capture" aria-hidden="true" inert>
    <FormCreate :rule="snapshot.rules" :option="snapshot.options" disabled />
  </div>
</template>

<script setup>
import { nextTick, provide, ref, shallowRef } from "vue";
import { experimentReportSnapshotKey, experimentReportSnapshotTaskKey } from "../form/experimentFormModel";
import { useBusinessFormRenderer } from "../form/experimentFormRuntime";
import { snapshotForm } from "./experimentFormMarkup.js";

const renderer = useBusinessFormRenderer();
const FormCreate = renderer.$form();
const root = ref();
const snapshot = shallowRef();
let pendingTasks;
provide(experimentReportSnapshotKey, true);
provide(experimentReportSnapshotTaskKey, task => pendingTasks?.push(task));

async function capture(definition, values = {}, { loadAsyncFields = false } = {}) {
  if (snapshot.value) throw new Error("报告表单快照正在生成");
  // 用 FormCreate 的解析器恢复规则及函数配置，并让记录值覆盖表单默认值。
  const rules = renderer.parseJson(JSON.stringify(definition.rules));
  const [options] = renderer.parseJson(JSON.stringify([definition.options]));
  const tasks = [];
  const controller = new AbortController();
  let timer;
  pendingTasks = loadAsyncFields ? tasks : undefined;
  try {
    snapshot.value = {
      rules,
      options: { ...options, submitBtn: false, resetBtn: false, formData: { ...options.formData, ...values } }
    };
    // 字段在 setup 中注册任务，挂载后再启动并等待查询和绘制。
    await nextTick();
    if (tasks.length) {
      await Promise.race([
        Promise.all(tasks.map(task => task(controller.signal))),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("等待报告表单字段渲染超时")), 15000);
        })
      ]);
    }
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const container = root.value;
    if (!container?.querySelector(".form-create")) throw new Error("自定义表单渲染失败");
    const formName = definition.options.formName;
    const title = typeof formName === "string" && formName.trim() ? formName.trim() : "自定义表单";
    return { title, html: snapshotForm(container) };
  } finally {
    clearTimeout(timer);
    controller.abort();
    pendingTasks = undefined;
    // capture 结束后卸载临时表单，释放实例和子组件。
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
