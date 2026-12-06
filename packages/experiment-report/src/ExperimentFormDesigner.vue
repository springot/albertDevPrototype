<template>
  <section class="formcreate-wangeditor-pdf-panel experiment-form-designer">
    <Spin :spinning="loading || saving" wrapper-class-name="experiment-form-designer-spin">
      <FcDesigner ref="designer" height="100%" :config="config" @save="handleSave" />
    </Spin>
  </section>
</template>

<script setup lang="ts">
import FcDesigner, { type Config } from "@form-create/antd-designer";
import type { Options } from "@form-create/ant-design-vue";
import { message, Spin } from "ant-design-vue";
import { onMounted, ref } from "vue";
import { businessMenu, createBusinessRules, useBusinessFormRenderer } from "./form/experimentFormRuntime";
import { useExperimentReportDataSource } from "./runtime";

defineOptions({ name: "ExperimentFormDesigner" });
const dataSource = useExperimentReportDataSource();
const renderer = useBusinessFormRenderer();
const designer = ref<InstanceType<typeof FcDesigner>>();
const config: Config = { showSaveBtn: true, showAi: false };
const loading = ref(true);
const saving = ref(false);

onMounted(async () => {
  const instance = designer.value;
  if (!instance) return;
  // 先让设计器识别业务组件，再加载已保存的规则，保证回显能找到自定义类型。
  instance.addMenu({ ...businessMenu });
  instance.addComponent(createBusinessRules());
  try {
    const form = await dataSource.loadForm();
    if (!form) return;
    const { definition } = form;
    const [options] = renderer.parseJson(JSON.stringify([definition.options]));
    instance.setOption(options as Options);
    instance.setRule(JSON.stringify(definition.rules));
  } catch (error) {
    message.error(error instanceof Error ? error.message : "读取表单配置失败");
  } finally {
    loading.value = false;
  }
});

async function handleSave({ rule, options }: { rule: string; options: string }) {
  if (loading.value || saving.value) return;
  saving.value = true;
  try {
    // 设计器返回 JSON 文本，解析后按规则和全局选项一起提交。
    await dataSource.saveForm({ rules: JSON.parse(rule), options: JSON.parse(options) });
    message.success("实验表单配置已保存");
  } catch (error) {
    message.error(error instanceof Error ? error.message : "保存表单配置失败");
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped lang="scss">
.experiment-form-designer {
  box-sizing: border-box;
  height: 100%;
  min-height: 560px;
  padding: 0;
  overflow: hidden;
}
.experiment-form-designer :deep(.experiment-form-designer-spin),
.experiment-form-designer :deep(.experiment-form-designer-spin > .ant-spin-container) {
  height: 100%;
}
</style>
