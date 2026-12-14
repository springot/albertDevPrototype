<template>
  <Drawer
    v-model:open="open"
    title="新增表单记录"
    width="min(760px, 100vw)"
    destroy-on-close
    :closable="!saving"
    :mask-closable="!saving"
    :keyboard="!saving"
  >
    <Spin :spinning="loading">
      <template v-if="form">
        <Form layout="vertical">
          <Form.Item label="表单名称" required>
            <Input v-model:value="name" aria-label="表单名称" />
          </Form.Item>
          <Form.Item label="表单编码" required>
            <Input v-model:value="code" aria-label="表单编码" />
          </Form.Item>
        </Form>
        <div ref="formRoot">
          <FormCreate v-model:api="api" :rule="form.rules" :option="form.options" />
        </div>
      </template>
      <p v-else-if="error" role="alert">{{ error }}</p>
    </Spin>
    <template #footer>
      <Space>
        <Button :disabled="saving" @click="open = false">取消</Button>
        <Button type="primary" :loading="saving" :disabled="!api || loading" @click="save">保存</Button>
      </Space>
    </template>
  </Drawer>
</template>

<script setup>
import { Button, Drawer, Form, Input, message, Space, Spin } from "ant-design-vue";
import { ref, shallowRef, watch } from "vue";
import { useBusinessFormRenderer } from "../form/experimentFormRuntime";
import { snapshotForm } from "../report/experimentFormMarkup.js";
import { useExperimentReportDataSource } from "../runtime";

const open = defineModel("open", { type: Boolean, required: true });
const emit = defineEmits(["saved"]);
const dataSource = useExperimentReportDataSource();
const renderer = useBusinessFormRenderer();
const FormCreate = renderer.$form();
const formRoot = ref();
const api = shallowRef();
const form = shallowRef();
const name = ref("");
const code = ref("");
const error = ref("");
const loading = ref(false);
const saving = ref(false);

watch(open, async (visible, _previous, onCleanup) => {
  if (!visible) return;
  // 关闭或再次打开抽屉后，忽略上一次加载返回的表单配置。
  let current = true;
  onCleanup(() => (current = false));
  api.value = undefined;
  form.value = undefined;
  name.value = "";
  code.value = "";
  error.value = "";
  loading.value = true;
  try {
    const result = await dataSource.loadForm();
    if (!current) return;
    if (!result?.definition.rules.length) throw new Error("请先在自定义表单配置页保存表单");
    const { definition, revision } = result;
    const rules = renderer.parseJson(JSON.stringify(definition.rules));
    const [options] = renderer.parseJson(JSON.stringify([definition.options]));
    form.value = { revision, rules, options: { ...options, submitBtn: false, resetBtn: false } };
  } catch (cause) {
    if (current) error.value = cause instanceof Error ? cause.message : "读取表单配置失败";
  } finally {
    if (current) loading.value = false;
  }
});

async function save() {
  const formApi = api.value;
  if (saving.value || !formApi || !form.value) return;
  if (!name.value.trim() || !code.value.trim()) return message.warning("请填写表单名称和表单编码");

  saving.value = true;
  try {
    const valid = await formApi.validate().catch(() => false);
    if (!valid) return message.warning("请检查表单中的填写项");
    // 提交时直接截取当前已渲染表单的静态快照，与版本和字段值一起保存。
    const snapshotHtml = formRoot.value ? snapshotForm(formRoot.value) : "";
    const record = await dataSource.createRecord({
      revision: form.value.revision,
      values: formApi.formData(),
      snapshotHtml,
      name: name.value.trim(),
      code: code.value.trim()
    });
    emit("saved", record);
    open.value = false;
    message.success("表单记录已保存");
  } catch (cause) {
    message.error(cause instanceof Error ? cause.message : "保存表单记录失败");
  } finally {
    saving.value = false;
  }
}
</script>
