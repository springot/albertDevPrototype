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
        <FormCreate v-model:api="api" :rule="form.rules" :option="form.options" />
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
import { Button, Drawer, Form, Input, Space, Spin } from "ant-design-vue";
import { ElMessage } from "element-plus";
import { provide, ref, shallowRef, watch } from "vue";
import { createFormRecord, loadRecordForm } from "@/views/form/customForm/api";
import { curveQueriesKey } from "@/views/form/customForm/curveChart";
import { useBusinessFormRenderer } from "@/views/form/customForm/designer";

const open = defineModel("open", { type: Boolean, required: true });
const emit = defineEmits(["saved"]);
const renderer = useBusinessFormRenderer();
const FormCreate = renderer.$form();
const api = shallowRef();
const form = shallowRef();
const curveQueries = shallowRef({});
const name = ref("");
const code = ref("");
const error = ref("");
const loading = ref(false);
const saving = ref(false);
// 抽屉中的曲线组件把查到数据时的查询条件写到这里，保存时随字段值提交。
provide(curveQueriesKey, curveQueries);

watch(open, async (visible, _previous, onCleanup) => {
  if (!visible) return;
  // 关闭或再次打开抽屉后，忽略上一次加载返回的表单配置。
  let current = true;
  onCleanup(() => (current = false));
  api.value = undefined;
  form.value = undefined;
  curveQueries.value = {};
  name.value = "";
  code.value = "";
  error.value = "";
  loading.value = true;
  try {
    const result = await loadRecordForm();
    if (!current) return;
    if (!result) throw new Error("请先在自定义表单配置页保存表单");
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
  if (!name.value.trim() || !code.value.trim()) return ElMessage.warning("请填写表单名称和表单编码");

  saving.value = true;
  try {
    const valid = await formApi.validate().catch(() => false);
    if (!valid) return ElMessage.warning("请检查表单中的填写项");
    // 提交填写时的表单版本，服务端会把对应的表单定义和字段值一起保存。
    const record = await createFormRecord({
      revision: form.value.revision,
      values: formApi.formData(),
      curveQueries: curveQueries.value,
      name: name.value.trim(),
      code: code.value.trim()
    });
    emit("saved", record);
    open.value = false;
    ElMessage.success("表单记录已保存");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "保存表单记录失败");
  } finally {
    saving.value = false;
  }
}
</script>
