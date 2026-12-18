<template>
  <section class="formcreate-wangeditor-pdf-panel experiment-records-page">
    <header class="experiment-records-header">
      <h2>表单记录列表</h2>
      <Space wrap>
        <Button @click="router.push(formRoute)">自定义表单配置</Button>
        <Button @click="router.push(reportRoute)">新增报告配置</Button>
        <Button type="primary" :disabled="loading" @click="drawerOpen = true">新增表单记录</Button>
      </Space>
    </header>

    <p v-if="listError" role="alert">{{ listError }} <Button type="link" @click="loadRecords">重试</Button></p>
    <Table row-key="id" :columns="columns" :data-source="records" :loading="loading">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'savedAt'">{{ dayjs(record.savedAt).format("YYYY-MM-DD HH:mm:ss") }}</template>
        <Button v-if="column.key === 'actions'" type="link" :disabled="previewing" @click="openPreview(record.id, record.name)">
          报告预览
        </Button>
      </template>
    </Table>

    <ExperimentRecordDrawer v-model:open="drawerOpen" @saved="records.unshift($event)" />
    <ExperimentFormSnapshot ref="formSnapshot" />
    <ExperimentPrintPreview
      v-model:open="previewOpen"
      :title="`报告预览 · ${previewName}`"
      :html="previewHtml"
      :loading="previewing"
      :error="previewError"
      show-save
      @save="savePreviewPdf"
    />
  </section>
</template>

<script setup lang="ts">
import { Button, message, Space, Table } from "ant-design-vue";
import dayjs from "dayjs";
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useRouter, type RouteLocationRaw } from "vue-router";
import type { FormRecordSummary } from "./form/experimentFormModel";
import ExperimentPrintPreview from "./report/ExperimentPrintPreview.vue";
import { renderRecordBody } from "./report/experimentReportEditor.js";
import { renderFlyingSaucerDocument, renderReportDocument } from "./report/experimentPrintDocument.js";
import ExperimentFormSnapshot from "./report/ExperimentFormSnapshot.vue";
import ExperimentRecordDrawer from "./records/ExperimentRecordDrawer.vue";
import { useExperimentReportDataSource } from "./runtime";

defineOptions({ name: "ExperimentFormRecords" });
withDefaults(defineProps<{ formRoute?: RouteLocationRaw; reportRoute?: RouteLocationRaw }>(), {
  formRoute: () => ({ name: "experimentFormDesigner" }),
  reportRoute: () => ({ name: "experimentReportDesigner" })
});
const dataSource = useExperimentReportDataSource();
const router = useRouter();
const columns = [
  { title: "表单名称", dataIndex: "name" },
  { title: "表单编码", dataIndex: "code" },
  { title: "保存时间", key: "savedAt", width: 185 },
  { title: "操作", key: "actions", width: 110 }
];
const records = ref<FormRecordSummary[]>([]);
const loading = ref(false);
const listError = ref("");
const drawerOpen = ref(false);
const formSnapshot = ref<InstanceType<typeof ExperimentFormSnapshot>>();
const previewOpen = ref(false);
const previewName = ref("");
const previewing = ref(false);
const previewHtml = ref("");
const previewError = ref("");
const previewPdfPayload = shallowRef<{ title: string; xhtml: string; watermark: unknown } | null>(null);

async function loadRecords() {
  loading.value = true;
  listError.value = "";
  try {
    records.value = await dataSource.listRecords();
  } catch (error) {
    listError.value = error instanceof Error ? error.message : "读取表单记录失败";
  } finally {
    loading.value = false;
  }
}

async function openPreview(id: string, name: string) {
  if (previewing.value) return;
  previewHtml.value = "";
  previewPdfPayload.value = null;
  previewName.value = name;
  previewError.value = "";
  previewOpen.value = true;
  previewing.value = true;
  try {
    const [report, record, approvalData] = await Promise.all([
      dataSource.loadReport(),
      dataSource.getRecord(id),
      dataSource.getRecordApproval ? dataSource.getRecordApproval(id) : Promise.resolve(undefined)
    ]);
    if (!previewOpen.value) return;
    if (!report) throw new Error("请先完成报告配置并保存");
    const snapshot = formSnapshot.value;
    if (!snapshot) throw new Error("报告表单尚未加载");
    const body = await renderRecordBody(report, () => snapshot.capture(record.definition, record.values), approvalData);
    if (previewOpen.value) {
      previewHtml.value = renderReportDocument(body, report.elements, name);
      previewPdfPayload.value = {
        title: name,
        xhtml: renderFlyingSaucerDocument(body, report.elements, name),
        watermark: report.elements.watermark
      };
    }
  } catch (error) {
    if (previewOpen.value) previewError.value = error instanceof Error ? error.message : "生成报告预览失败";
  } finally {
    previewing.value = false;
  }
}

function savePreviewPdf() {
  if (!previewPdfPayload.value) return;
  console.log("[flying-saucer-pdf] 报告参数:", previewPdfPayload.value);
  console.log("[flying-saucer-pdf] XHTML:\n", previewPdfPayload.value.xhtml);
  message.success("已在控制台打印 flying-saucer-pdf 报告内容");
}

watch(previewOpen, open => {
  if (!open) {
    previewHtml.value = "";
    previewPdfPayload.value = null;
  }
});
onMounted(loadRecords);
onBeforeUnmount(() => {
  previewOpen.value = false;
  previewHtml.value = "";
  previewPdfPayload.value = null;
});
</script>

<style scoped>
.experiment-records-page {
  min-height: 280px;
  padding: 20px;
}
.experiment-records-header {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.experiment-records-header h2 {
  margin: 0;
  font-size: 18px;
}
</style>
