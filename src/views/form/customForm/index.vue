<template>
  <section v-loading="loading || saving" class="card custom-form-page">
    <FcDesigner ref="designer" height="100%" :config="config" @save="handleSave" />
  </section>
</template>

<script setup lang="ts" name="customForm">
import FcDesigner, { type Config } from "@form-create/antd-designer";
import type { Options } from "@form-create/ant-design-vue";
import Antd from "ant-design-vue";
import { ElMessage } from "element-plus";
import { getCurrentInstance, onMounted, ref } from "vue";
import { loadForm, saveForm } from "./api";
import { businessMenu, businessRules } from "./designer";

getCurrentInstance()?.appContext.app.use(Antd);

const designer = ref<InstanceType<typeof FcDesigner>>();
const config: Config = { showSaveBtn: true, showAi: false };
const loading = ref(true);
const saving = ref(false);

onMounted(async () => {
  const instance = designer.value;
  if (!instance) return;
  instance.addMenu({ ...businessMenu });
  instance.addComponent(businessRules);
  try {
    const definition = await loadForm();
    if (!definition) return;
    const [options] = FcDesigner.formCreate.parseJson(JSON.stringify([definition.options]));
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
    await saveForm({ rules: JSON.parse(rule), options: JSON.parse(options) });
    ElMessage.success("表单配置已保存到 local-data/custom-form.json");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存表单配置失败");
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped lang="scss">
.custom-form-page {
  box-sizing: border-box;
  height: 100%;
  min-height: 560px;
  padding: 0;
  overflow: hidden;
}
</style>
