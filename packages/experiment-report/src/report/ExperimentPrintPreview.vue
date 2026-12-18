<template>
  <Modal v-model:open="open" :title="title" width="min(1100px, 94vw)">
    <Spin v-if="loading" />
    <Alert v-else-if="error" type="error" show-icon :message="error" />
    <iframe
      v-else-if="open && html"
      ref="frame"
      class="experiment-print-preview"
      title="实验报告打印预览"
      sandbox="allow-same-origin allow-modals"
      :srcdoc="html"
      @load="preparePrint"
    />
    <template #footer>
      <p v-if="printError" class="experiment-print-error" role="alert">{{ printError }}</p>
      <Button v-if="showSave && html && !error" :disabled="!ready || loading" @click="emit('save')">保存</Button>
      <Button v-if="html && !error" type="primary" :disabled="!ready || loading" @click="print">打印 / 另存为 PDF</Button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { Alert, Button, Modal, Spin } from "ant-design-vue";
import { ref, watch } from "vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ title: string; html: string; loading?: boolean; error?: string; showSave?: boolean }>();
const emit = defineEmits<{ save: [] }>();
const frame = ref<HTMLIFrameElement>();
const ready = ref(false);
const printError = ref("");

watch([open, () => props.html], () => {
  ready.value = false;
  printError.value = "";
});

async function preparePrint() {
  ready.value = false;
  const document = frame.value?.contentDocument;
  if (!document?.querySelector("main")) return;
  await document.fonts?.ready;
  if (open.value && document === frame.value?.contentDocument) ready.value = true;
}

function print() {
  const printWindow = frame.value?.contentWindow;
  if (!ready.value || !printWindow) return;
  try {
    printWindow.focus();
    printWindow.print();
  } catch {
    printError.value = "无法打开浏览器打印窗口";
  }
}
</script>

<style scoped>
.experiment-print-preview {
  display: block;
  width: 100%;
  height: min(70vh, 820px);
  border: 1px solid #e4e7ed;
}
.experiment-print-error {
  color: #d9363e;
}
</style>
