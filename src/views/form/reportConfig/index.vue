<template>
  <Spin :spinning="loading" wrapper-class-name="card report-config-page">
    <Flex component="header" class="report-config-toolbar" align="center" justify="space-between" wrap="wrap" gap="small">
      <Typography.Title :level="5" style="margin: 0">报告配置</Typography.Title>
      <Space class="report-config-actions" wrap>
        <Button type="primary" :loading="saving" :disabled="importing || !editor" @click="save">保存</Button>
        <Button :disabled="importing || !editor" @click="preview">预览</Button>
        <Popconfirm title="清空当前报告内容和设置？" ok-text="清空" cancel-text="取消" @confirm="clearReport">
          <Button danger :disabled="importing || !editor">清空</Button>
        </Popconfirm>
      </Space>
    </Flex>

    <div class="report-config-layout">
      <aside class="report-config-library" aria-label="报告组件和元素">
        <Collapse v-model:active-key="openPanels" :bordered="false" size="small">
          <Collapse.Panel key="blocks" header="报告组件">
            <Row class="report-block-list" :gutter="[8, 8]">
              <Col v-for="item in palette" :key="item.kind" :xs="8" :md="12">
                <Button
                  block
                  draggable="true"
                  class="report-block-button"
                  :disabled="!editor || (importing && item.kind === 'form')"
                  @dragstart="startDrag($event, item.kind)"
                  @click="addBlock(item.kind)"
                >
                  <Space direction="vertical" :size="4">
                    <component :is="item.icon" aria-hidden="true" />
                    <span>{{ REPORT_BLOCK_NAMES[item.kind] }}</span>
                  </Space>
                </Button>
              </Col>
            </Row>
          </Collapse.Panel>
          <Collapse.Panel key="elements" header="报告元素">
            <Flex vertical gap="small">
              <Flex v-for="kind in elementKinds" :key="kind" align="center" justify="space-between">
                <Button size="small" type="text" :disabled="!elements[kind].enabled" @click="selectElement(kind)">
                  {{ REPORT_ELEMENT_NAMES[kind] }}
                </Button>
                <Switch
                  size="small"
                  :aria-label="REPORT_ELEMENT_NAMES[kind]"
                  :checked="elements[kind].enabled"
                  @update:checked="toggleElement(kind, $event)"
                />
              </Flex>
            </Flex>
          </Collapse.Panel>
        </Collapse>
      </aside>

      <Flex component="main" class="report-config-center" vertical>
        <Toolbar class="report-editor-toolbar" :editor="editor" :default-config="toolbarConfig" mode="simple" />
        <div
          ref="canvas"
          class="report-editor-scroll"
          @dragover.capture="allowDrop"
          @drop.capture="dropBlock"
          @click="selectFromCanvas"
        >
          <div
            class="report-editor-paper"
            :style="{ '--report-paper-color': elements.background.enabled ? elements.background.color : '#ffffff' }"
          >
            <div v-if="elements.header.enabled" class="report-paper-header" :style="marginTextStyle(elements.header)">
              {{ elements.header.text }}
            </div>
            <div v-if="elements.watermark.enabled" class="report-paper-watermark" :style="watermarkStyle">
              {{ elements.watermark.text }}
            </div>
            <Editor
              v-if="!loading"
              class="report-editor-content"
              :default-content="initialContent"
              :default-config="editorConfig"
              mode="simple"
              @on-created="editor = $event"
              @on-change="refreshSelectedBlock"
            />
            <div v-if="elements.footer.enabled" class="report-paper-footer" :style="marginTextStyle(elements.footer)">
              {{ elements.footer.text }}
            </div>
          </div>
        </div>
      </Flex>

      <aside class="report-config-properties" aria-label="报告配置表单">
        <Card :title="panelTitle" size="small" :bordered="false">
          <Form v-if="selectedBlock || activeElement" layout="vertical">
            <template v-if="selectedBlock?.kind === 'cover'">
              <Form.Item label="封面名称">
                <Input aria-label="封面名称" :value="selectedBlock.title" @update:value="patchBlock({ title: $event })" />
              </Form.Item>
              <Divider orientation="left" plain>封面信息</Divider>
              <Form.Item label="单位">
                <Input aria-label="单位" :value="selectedBlock.unit" @update:value="patchBlock({ unit: $event })" />
              </Form.Item>
              <Form.Item label="报告人">
                <Input aria-label="报告人" :value="selectedBlock.author" @update:value="patchBlock({ author: $event })" />
              </Form.Item>
              <Form.Item label="时间">
                <DatePicker
                  aria-label="时间"
                  placeholder="请选择时间"
                  value-format="YYYY-MM-DD"
                  :locale="zhCN.DatePicker"
                  :value="selectedBlock.date || undefined"
                  @update:value="patchBlock({ date: String($event ?? '') })"
                />
              </Form.Item>
            </template>
            <template v-else-if="selectedBlock?.kind === 'heading' || selectedBlock?.kind === 'paragraph'">
              <Form.Item :label="selectedBlock.kind === 'heading' ? '标题名称' : '名称'">
                <Input
                  :aria-label="selectedBlock.kind === 'heading' ? '标题名称' : '名称'"
                  :value="selectedBlock.title"
                  @update:value="patchBlock({ title: $event })"
                />
              </Form.Item>
              <Form.Item v-if="selectedBlock.kind === 'paragraph'" label="内容">
                <Input.TextArea
                  aria-label="内容"
                  :rows="5"
                  :value="selectedBlock.text"
                  @update:value="patchBlock({ text: $event })"
                />
              </Form.Item>
              <Form.Item label="字号">
                <Select :value="selectedBlock.size" :options="fontSizes" @update:value="patchBlock({ size: Number($event) })" />
              </Form.Item>
              <Flex align="center" :gap="16">
                <Form.Item label="文字颜色">
                  <input
                    type="color"
                    aria-label="文字颜色"
                    :value="selectedBlock.color"
                    @input="patchBlock({ color: inputValue($event) })"
                  />
                </Form.Item>
                <Checkbox :checked="selectedBlock.bold" @update:checked="patchBlock({ bold: Boolean($event) })">加粗</Checkbox>
              </Flex>
            </template>
            <template v-else-if="activeMargin">
              <Form.Item label="文字">
                <Input v-model:value="activeMargin.text" :aria-label="`${panelTitle}文字`" />
              </Form.Item>
              <Form.Item label="文字大小（px）">
                <InputNumber
                  :min="8"
                  :max="48"
                  :value="activeMargin.size"
                  @update:value="activeMargin.size = Number($event ?? 12)"
                />
              </Form.Item>
              <Form.Item label="对齐方式">
                <Select v-model:value="activeMargin.align" :options="alignments" />
              </Form.Item>
            </template>
            <template v-else-if="activeElement === 'watermark'">
              <Form.Item label="水印文字">
                <Input v-model:value="elements.watermark.text" aria-label="水印文字" />
              </Form.Item>
              <Form.Item v-for="field in watermarkFields" :key="field.key" :label="field.label">
                <InputNumber
                  :aria-label="field.label"
                  :min="field.min"
                  :max="field.max"
                  :value="elements.watermark[field.key]"
                  @update:value="elements.watermark[field.key] = Number($event ?? field.fallback)"
                />
              </Form.Item>
            </template>
            <Form.Item v-else-if="activeElement === 'background'" label="报告背景颜色">
              <input v-model="elements.background.color" type="color" aria-label="报告背景颜色" />
            </Form.Item>
            <Button v-if="selectedBlock" danger @click="removeBlock">删除组件</Button>
          </Form>
          <Typography.Text v-else type="secondary">拖入或选中组件后可编辑设置。</Typography.Text>
        </Card>
      </aside>
    </div>

    <ReportFormSnapshot ref="formSnapshot" />

    <Modal v-model:open="previewOpen" title="报告预览" width="min(1100px, 94vw)" @after-close="releasePreview">
      <Spin v-if="previewing" class="report-preview-status" />
      <Alert v-else-if="previewError" type="error" show-icon :message="previewError" />
      <iframe v-else-if="previewUrl" class="report-preview-frame" title="报告 PDF 预览" :src="previewUrl" />
      <template #footer>
        <Button v-if="previewUrl" :href="previewUrl" download="报告.pdf">下载预览 PDF</Button>
      </template>
    </Modal>
  </Spin>
</template>

<script setup name="reportConfig">
import {
  CopyOutlined,
  FileOutlined,
  FileTextOutlined,
  FontSizeOutlined,
  FormOutlined,
  MinusOutlined
} from "@ant-design/icons-vue";
import { SlateEditor, SlateTransforms } from "@wangeditor/editor";
import { Editor, Toolbar } from "@wangeditor/editor-for-vue";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Collapse,
  DatePicker,
  Divider,
  Flex,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Typography
} from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from "vue";
import { loadForm } from "@/views/form/customForm/api";
import { loadReport, previewReport, saveReport } from "./api.js";
import { createReportNode, getReportBody, isEmptyParagraph, isReportNode, isReportPage, restoreReportPages } from "./editor.js";
import { createReportElements, REPORT_BLOCK_NAMES, REPORT_ELEMENT_NAMES } from "./model.js";
import ReportFormSnapshot from "./ReportFormSnapshot.vue";
import "@wangeditor/editor/dist/css/style.css";

const palette = [
  { kind: "cover", icon: FileOutlined },
  { kind: "heading", icon: FontSizeOutlined },
  { kind: "paragraph", icon: FileTextOutlined },
  { kind: "page", icon: CopyOutlined },
  { kind: "divider", icon: MinusOutlined },
  { kind: "form", icon: FormOutlined }
];
const elementKinds = Object.keys(REPORT_ELEMENT_NAMES);
// 用独立的数据类型识别组件栏的拖拽，富文本中原有的文本拖拽仍由编辑器处理。
const dragType = "application/x-geeker-report-block";
const editorConfig = { placeholder: "拖入报告组件或直接输入内容", scroll: false, EXTEND_CONF: { reportPages: true } };
const toolbarConfig = {
  toolbarKeys: [
    "headerSelect",
    "bold",
    "italic",
    "underline",
    "color",
    "bulletedList",
    "numberedList",
    "justifyLeft",
    "justifyCenter",
    "justifyRight",
    "undo",
    "redo"
  ]
};
const fontSizes = [12, 14, 16, 18, 20, 24, 28, 32, 36, 48].map(value => ({ value, label: `${value} px` }));
const alignments = [
  { value: "left", label: "左对齐" },
  { value: "center", label: "居中" },
  { value: "right", label: "右对齐" }
];
const watermarkFields = [
  { key: "size", label: "文字大小（px）", min: 12, max: 120, fallback: 48 },
  { key: "opacity", label: "透明度（%）", min: 0, max: 100, fallback: 15 },
  { key: "angle", label: "倾斜角度（°）", min: -90, max: 90, fallback: -30 }
];

const openPanels = ref(["blocks", "elements"]);
const loading = ref(true);
const saving = ref(false);
const importing = ref(false);
const editor = shallowRef();
const initialContent = shallowRef();
const canvas = ref();
const formSnapshot = ref();
const elements = reactive(createReportElements());
const selectedBlock = shallowRef();
const activePageId = ref();
const activeElement = ref();
const previewOpen = ref(false);
const previewing = ref(false);
const previewUrl = ref("");
const previewError = ref("");

const panelTitle = computed(() => {
  if (activeElement.value) return REPORT_ELEMENT_NAMES[activeElement.value];
  return selectedBlock.value ? REPORT_BLOCK_NAMES[selectedBlock.value.kind] : "报告配置";
});
const activeMargin = computed(() => {
  const kind = activeElement.value;
  return kind === "header" || kind === "footer" ? elements[kind] : undefined;
});
const marginTextStyle = item => ({ fontSize: `${item.size}px`, textAlign: item.align });
const watermarkStyle = computed(() => ({
  fontSize: `${elements.watermark.size}px`,
  opacity: elements.watermark.opacity / 100,
  transform: `translate(-50%, -50%) rotate(${elements.watermark.angle}deg)`
}));
const inputValue = event => event.target.value;
const errorText = (error, fallback) => (error instanceof Error ? error.message : fallback);

function toggleElement(kind, enabled) {
  elements[kind].enabled = enabled;
  if (enabled) selectElement(kind);
  else if (activeElement.value === kind) activeElement.value = undefined;
}

function selectElement(kind) {
  selectedBlock.value = undefined;
  activeElement.value = kind;
  highlightBlock();
}

function selectFromCanvas(event) {
  const { target } = event;
  const pageId = target.closest("[data-report-page]")?.getAttribute("data-report-page");
  if (pageId) activePageId.value = pageId;
  const id = target.closest("[data-report-block]")?.getAttribute("data-report-block");
  const entry = findReportBlock(id);
  if (entry) {
    activeElement.value = undefined;
    selectedBlock.value = entry[0].block;
    highlightBlock();
  }
}

function findReportBlock(id) {
  const current = editor.value;
  if (!current || !id) return;
  for (const entry of SlateEditor.nodes(current, {
    at: [],
    match: node => isReportNode(node) && node.block.id === id
  })) {
    return entry;
  }
}

function highlightBlock() {
  canvas.value?.querySelectorAll("[data-report-block]").forEach(node => {
    node.classList.toggle("report-block-active", node.getAttribute("data-report-block") === selectedBlock.value?.id);
  });
}

function refreshSelectedBlock() {
  // Slate 更新节点后，用最新的节点数据回填右侧面板，并在下一帧更新选中边框。
  const id = selectedBlock.value?.id;
  if (id) {
    selectedBlock.value = findReportBlock(id)?.[0].block;
  }
  requestAnimationFrame(highlightBlock);
}

function patchBlock(patch) {
  const current = editor.value;
  const block = selectedBlock.value;
  const entry = findReportBlock(block?.id);
  if (!current || !block || !entry) return;
  // 属性编辑写回 Slate 节点，保存和预览读取的就是这里更新后的值。
  const next = { ...block, ...patch };
  SlateTransforms.setNodes(current, { block: next }, { at: entry[1], voids: true });
  selectedBlock.value = next;
  requestAnimationFrame(highlightBlock);
}

function removeBlock() {
  const current = editor.value;
  const entry = findReportBlock(selectedBlock.value?.id);
  if (!current || !entry) return;
  SlateTransforms.removeNodes(current, { at: entry[1], voids: true });
  selectedBlock.value = undefined;
}

function startDrag(event, kind) {
  event.dataTransfer?.setData(dragType, kind);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
}

function allowDrop(event) {
  if (!event.dataTransfer?.types.includes(dragType)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
}

function dropBlock(event) {
  const kind = event.dataTransfer?.getData(dragType) ?? "";
  if (!Object.hasOwn(REPORT_BLOCK_NAMES, kind)) return;
  event.preventDefault();
  event.stopPropagation();
  const current = editor.value;
  if (!current) return;
  if (kind === "cover") {
    void addBlock(kind);
    return;
  }
  if (kind === "page") {
    void addBlock(kind, { index: insertionIndex(current, current.children, event.clientY) });
    return;
  }
  // 正文组件先找松手位置所在的页，再计算它在页内的插入位置。
  const pages = current.children.filter(isReportPage);
  const page = pages.find(node => event.clientY <= current.toDOMNode(node).getBoundingClientRect().bottom) ?? pages.at(-1);
  const position = page && { pageId: page.block.id, index: insertionIndex(current, page.children, event.clientY) };
  void addBlock(kind, position);
}

function insertionIndex(current, children, y) {
  const index = children.findIndex(node => {
    const bounds = current.toDOMNode(node).getBoundingClientRect();
    return y < bounds.top + bounds.height / 2;
  });
  return index === -1 ? children.length : index;
}

async function importForm() {
  // 模板设计使用表单配置及默认值，记录的数据在按记录预览时才填入。
  const definition = await loadForm();
  if (!definition?.rules.length) throw new Error("请先在自定义表单配置页保存表单");
  return formSnapshot.value.capture(definition);
}

function contentEnd(children) {
  // 在末尾的空段落之前插入，给用户留一个可继续输入的光标位置。
  return children.length - (isEmptyParagraph(children.at(-1)) ? 1 : 0);
}

async function addBlock(kind, position) {
  const current = editor.value;
  if (!current || (kind === "form" && importing.value)) return;
  try {
    let form;
    if (kind === "form") {
      importing.value = true;
      form = await importForm();
    }
    if (editor.value !== current) return;
    const node = createReportNode(kind, form);
    const end = contentEnd(current.children);
    if (kind === "cover") {
      // 封面固定在最前面，新增正文页排在已有封面之后。
      SlateTransforms.insertNodes(current, node, { at: [0] });
    } else if (kind === "page") {
      const firstBody = current.children.findIndex(item => !isReportNode(item) || item.block.kind !== "cover");
      const index = Math.max(firstBody === -1 ? end : firstBody, Math.min(position?.index ?? end, end));
      SlateTransforms.insertNodes(current, node, { at: [index] });
      activePageId.value = node.block.id;
    } else {
      const pages = current.children.filter(isReportPage);
      const requested = pages.find(page => page.block.id === (position?.pageId ?? activePageId.value));
      const page = requested ?? pages.at(-1);
      if (page) {
        const end = contentEnd(page.children);
        const index = Math.min((requested && position?.index) ?? end, end);
        SlateTransforms.insertNodes(current, node, { at: [current.children.indexOf(page), index] });
        activePageId.value = page.block.id;
      } else {
        // 第一次放入正文组件时自动创建页面，并把组件插到该页内。
        const newPage = createReportNode("page");
        newPage.children.unshift(node);
        SlateTransforms.insertNodes(current, newPage, { at: [end] });
        activePageId.value = newPage.block.id;
      }
    }
    activeElement.value = undefined;
    selectedBlock.value = node.block;
    requestAnimationFrame(() => {
      highlightBlock();
      canvas.value
        ?.querySelector(`[data-report-block="${node.block.id}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  } catch (error) {
    message.error(errorText(error, "添加报告组件失败"));
  } finally {
    if (kind === "form") importing.value = false;
  }
}

async function save() {
  const current = editor.value;
  if (saving.value || !current) return;
  if (current.isEmpty() && !current.children.some(isReportNode)) return message.warning("请先添加报告内容");
  saving.value = true;
  try {
    // 保存可编辑的节点和报告元素配置，打开草稿时可直接回填。
    await saveReport({ content: current.children, elements });
    message.success("报告配置已保存");
  } catch (error) {
    message.error(errorText(error, "保存报告配置失败"));
  } finally {
    saving.value = false;
  }
}

async function preview() {
  // 直接预览编辑器当前内容，包含还未保存的更改。
  const body = getReportBody(editor.value);
  if (previewing.value) return;
  if (!body) return message.warning("请先添加报告内容");
  releasePreview();
  previewError.value = "";
  previewOpen.value = true;
  previewing.value = true;
  try {
    const pdf = await previewReport({ body, elements });
    if (previewOpen.value) previewUrl.value = URL.createObjectURL(pdf);
  } catch (error) {
    previewError.value = errorText(error, "生成预览失败");
  } finally {
    previewing.value = false;
  }
}

function releasePreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = "";
}

function clearReport() {
  Object.assign(elements, createReportElements());
  activeElement.value = undefined;
  selectedBlock.value = undefined;
  activePageId.value = undefined;
  const current = editor.value;
  if (current) {
    SlateTransforms.removeNodes(current, { at: [], match: (_node, path) => path.length === 1, voids: true });
  }
}

onMounted(async () => {
  try {
    const report = await loadReport();
    if (report) {
      // 编辑器等草稿加载完成后再挂载，确保首次渲染就能读到初始节点。
      Object.assign(elements, report.elements);
      initialContent.value = restoreReportPages(report.content);
    }
  } catch (error) {
    message.error(errorText(error, "读取报告配置失败"));
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => {
  previewOpen.value = false;
  releasePreview();
  editor.value?.destroy();
  editor.value = undefined;
});
</script>

<style lang="scss" src="./index.scss"></style>
