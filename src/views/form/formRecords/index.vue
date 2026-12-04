<template>
  <section class="card form-records-page">
    <header class="form-records-header">
      <h2>表单记录列表</h2>
      <Space wrap>
        <Button @click="router.push({ name: 'customForm' })">自定义表单配置</Button>
        <Button @click="router.push({ name: 'reportConfig' })">新增报告配置</Button>
        <Button type="primary" :disabled="loading" @click="drawerOpen = true">新增表单记录</Button>
      </Space>
    </header>

    <p v-if="listError" role="alert">{{ listError }} <Button type="link" @click="loadRecords">重试</Button></p>
    <Table row-key="id" :columns="columns" :data-source="records" :loading="loading">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'savedAt'">{{ dayjs(record.savedAt).format("YYYY-MM-DD HH:mm:ss") }}</template>
        <Button v-if="column.key === 'actions'" type="link" :disabled="previewing" @click="openPreview(record)">报告预览</Button>
      </template>
    </Table>

    <FormRecordDrawer v-model:open="drawerOpen" @saved="records.unshift($event)" />
    <ReportFormSnapshot ref="formSnapshot" />
    <Modal v-model:open="previewOpen" width="min(1100px, 94vw)" :footer="null">
      <template #title>
        <Space wrap>
          <span>报告预览 · {{ previewName }}</span>
          <Button v-if="previewUrl" type="primary" :href="previewUrl" :download="`${previewName}.pdf`">导出 PDF</Button>
        </Space>
      </template>
      <Spin v-if="previewing" />
      <p v-else-if="previewError" role="alert">{{ previewError }}</p>
      <iframe v-else-if="previewUrl" class="form-records-preview" title="表单记录 PDF 预览" :src="previewUrl" />
    </Modal>
  </section>
</template>

<script setup name="formRecords">
import { Button, Modal, Space, Spin, Table } from "ant-design-vue";
import dayjs from "dayjs";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { loadFormRecord, loadFormRecords } from "@/views/form/customForm/api";
import { loadReport, previewReport } from "@/views/form/reportConfig/api.js";
import { renderRecordBody } from "@/views/form/reportConfig/editor.js";
import ReportFormSnapshot from "@/views/form/reportConfig/ReportFormSnapshot.vue";
import FormRecordDrawer from "./FormRecordDrawer.vue";

const router = useRouter();
const columns = [
  { title: "表单名称", dataIndex: "name" },
  { title: "表单编码", dataIndex: "code" },
  { title: "保存时间", key: "savedAt", width: 185 },
  { title: "操作", key: "actions", width: 110 }
];
const records = ref([]);
const loading = ref(false);
const listError = ref("");
const drawerOpen = ref(false);
const formSnapshot = ref();
const previewOpen = ref(false);
const previewName = ref("");
const previewing = ref(false);
const previewUrl = ref("");
const previewError = ref("");

async function loadRecords() {
  loading.value = true;
  listError.value = "";
  try {
    records.value = await loadFormRecords();
  } catch (error) {
    listError.value = error instanceof Error ? error.message : "读取表单记录失败";
  } finally {
    loading.value = false;
  }
}

async function openPreview(summary) {
  if (previewing.value) return;
  releasePreview();
  previewName.value = summary.name;
  previewError.value = "";
  previewOpen.value = true;
  previewing.value = true;
  try {
    // 报告模板提供排版，所选记录提供当时的表单定义、填写值和曲线查询条件。
    const [report, record] = await Promise.all([loadReport(), loadFormRecord(summary.id)]);
    if (!previewOpen.value) return;
    if (!report) throw new Error("请先完成报告配置并保存");
    const body = await renderRecordBody(report, () =>
      formSnapshot.value.capture(record.definition, {
        values: record.values,
        curveQueries: record.curveQueries,
        showSampleCurves: false
      })
    );
    if (!previewOpen.value) return;
    // 弹窗和导出按钮使用同一个 PDF 地址，用户下载的就是这次预览的内容。
    const pdf = await previewReport({ body, elements: report.elements });
    if (previewOpen.value) previewUrl.value = URL.createObjectURL(pdf);
  } catch (error) {
    if (previewOpen.value) previewError.value = error instanceof Error ? error.message : "生成报告预览失败";
  } finally {
    previewing.value = false;
  }
}

function releasePreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = "";
}

watch(previewOpen, open => {
  if (!open) releasePreview();
});
onMounted(loadRecords);
onBeforeUnmount(() => {
  previewOpen.value = false;
  releasePreview();
});
</script>

<style scoped>
.form-records-page {
  min-height: 280px;
}

.form-records-header {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.form-records-header h2 {
  margin: 0;
  font-size: 18px;
}

.form-records-preview {
  display: block;
  width: 100%;
  height: min(75vh, 860px);
  border: 0;
}
</style>
