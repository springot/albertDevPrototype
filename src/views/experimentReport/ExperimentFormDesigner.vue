<template>
  <section v-loading="loading || saving" class="card experiment-form-designer">
    <FcDesigner ref="designer" height="100%" :config="config" @save="handleSave" />
  </section>
</template>

<script setup lang="ts" name="experimentFormDesigner">
import FcDesigner, { type Config } from "@form-create/antd-designer";
import type { Options } from "@form-create/ant-design-vue";
import { ElMessage } from "element-plus";
import { onMounted, ref } from "vue";
import { loadForm, saveForm } from "./experimentReportApi";
import { businessMenu, createBusinessRules, useBusinessFormRenderer } from "./form/experimentFormRuntime";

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
    const definition = await loadForm();
    if (!definition) return;
    const [options] = renderer.parseJson(JSON.stringify([definition.options]));
    instance.setOption(options as Options);
    instance.setRule(JSON.stringify(definition.rules));
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "读取表单配置失败");
  } finally {
    loading.value = false;
  }
});

async function handleSave({ rule, options }: { rule: string; options: string }) {
  if (loading.value || saving.value) return;
  saving.value = true;
  try {
    // 设计器返回 JSON 文本，解析后按规则和全局选项一起提交。
    await saveForm({ rules: JSON.parse(rule), options: JSON.parse(options) });
    ElMessage.success("实验表单配置已保存");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存表单配置失败");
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
</style>
