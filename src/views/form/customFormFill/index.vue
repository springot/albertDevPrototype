<template>
  <section v-loading="loading" class="card form-fill-page">
    <header class="form-fill-page__header">
      <h2>{{ form?.title || "自定义表单填写页" }}</h2>
      <div v-if="form" class="form-fill-page__actions">
        <span v-if="savedAt" role="status">上次保存 {{ dayjs(savedAt).format("YYYY-MM-DD HH:mm:ss") }}</span>
        <el-button type="primary" :disabled="!formApi" :loading="saving" @click="saveEntry">保存填写数据</el-button>
      </div>
    </header>

    <FormCreate v-if="form" v-model:api="formApi" :rule="form.rules" :option="form.options" />
    <div v-else-if="loadError" class="form-fill-page__error">
      <el-alert type="error" :title="loadError" :closable="false" show-icon />
      <el-button @click="load">重试</el-button>
    </div>
    <el-empty v-else-if="!loading" description="请先在自定义表单配置页添加组件并保存">
      <el-button type="primary" @click="router.push({ name: 'customForm' })">前往配置页</el-button>
    </el-empty>
  </section>
</template>

<script setup lang="ts" name="customFormFill">
import type { Api, FormRule, Options } from "@form-create/ant-design-vue";
import dayjs from "dayjs";
import { ElMessage } from "element-plus";
import { onMounted, provide, ref, shallowRef } from "vue";
import { useRouter } from "vue-router";
import { loadFillableForm, saveFormEntry } from "@/views/form/customForm/api";
import { curveQueriesKey } from "@/views/form/customForm/curveChart";
import { useBusinessFormRenderer } from "@/views/form/customForm/designer";
import type { CurveQueries } from "@/views/form/customForm/model";

const renderer = useBusinessFormRenderer();
const FormCreate = renderer.$form();
const router = useRouter();
const loading = ref(true);
const saving = ref(false);
const loadError = ref("");
const savedAt = ref("");
const formApi = shallowRef<Api>();
const form = shallowRef<{ revision: string; title: string; rules: FormRule[]; options: Options }>();
const curveQueries = shallowRef<CurveQueries>({});
provide(curveQueriesKey, curveQueries);

async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const result = await loadFillableForm();
    if (!result) return;

    const { definition, revision, entry } = result;
    const rules = renderer.parseJson(JSON.stringify(definition.rules));
    const [storedOptions] = renderer.parseJson(JSON.stringify([definition.options]));
    const options = storedOptions as Options;
    const formName = definition.options.formName;
    curveQueries.value = entry?.curveQueries ?? {};
    form.value = {
      revision,
      title: typeof formName === "string" ? formName.trim() : "",
      rules,
      options: { ...options, submitBtn: false, formData: { ...options.formData, ...entry?.values } }
    };
    savedAt.value = entry?.savedAt ?? "";
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "读取表单失败";
  } finally {
    loading.value = false;
  }
}

async function saveEntry() {
  const api = formApi.value;
  const revision = form.value?.revision;
  if (saving.value || !api || !revision) return;

  saving.value = true;
  try {
    const valid = await api.validate().catch(() => false);
    if (!valid) {
      ElMessage.warning("请检查表单中的填写项");
      return;
    }
    const result = await saveFormEntry({ revision, values: api.formData(), curveQueries: curveQueries.value });
    savedAt.value = result.savedAt;
    ElMessage.success("填写数据已保存");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存填写数据失败");
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<style scoped lang="scss">
.form-fill-page {
  min-height: 280px;
}

.form-fill-page__header {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 16px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--el-border-color-light);
}

.form-fill-page__header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.form-fill-page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.form-fill-page__actions span {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.form-fill-page__error {
  display: grid;
  gap: 12px;
  justify-items: start;
}
</style>
