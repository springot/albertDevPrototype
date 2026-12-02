<template>
  <section v-loading="loading" class="card report-config-page">
    <header class="report-config-toolbar">
      <h2>报告配置</h2>
      <div class="report-config-actions">
        <a v-if="savedFile" :href="reportFileUrl(savedFile)" download>下载已保存 PDF</a>
        <Button type="primary" :loading="saving" :disabled="importing || !editor" @click="save">保存</Button>
        <Button :disabled="importing || !editor" @click="preview">预览</Button>
        <Popconfirm title="清空当前报告内容和设置？" ok-text="清空" cancel-text="取消" @confirm="clearReport">
          <Button danger :disabled="importing || !editor">清空</Button>
        </Popconfirm>
      </div>
    </header>

    <div class="report-config-layout">
      <aside class="report-config-library" aria-label="报告组件和元素">
        <Collapse v-model:active-key="openPanels" :bordered="false">
          <Collapse.Panel key="blocks" header="报告组件">
            <div class="report-block-list">
              <button
                v-for="item in palette"
                :key="item.kind"
                class="report-block-button"
                type="button"
                draggable="true"
                :disabled="!editor || (importing && item.kind === 'form')"
                @dragstart="startDrag($event, item.kind)"
                @click="addBlock(item.kind)"
              >
                <component :is="item.icon" aria-hidden="true" />
                <span>{{ REPORT_BLOCK_NAMES[item.kind] }}</span>
              </button>
            </div>
          </Collapse.Panel>
          <Collapse.Panel key="elements" header="报告元素">
            <div v-for="kind in elementKinds" :key="kind" class="report-element-toggle">
              <button type="button" :disabled="!elements[kind].enabled" @click="selectElement(kind)">
                {{ REPORT_ELEMENT_NAMES[kind] }}
              </button>
              <Switch
                size="small"
                :aria-label="REPORT_ELEMENT_NAMES[kind]"
                :checked="elements[kind].enabled"
                @update:checked="toggleElement(kind, Boolean($event))"
              />
            </div>
          </Collapse.Panel>
        </Collapse>
      </aside>

      <main class="report-config-center">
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
      </main>

      <aside class="report-config-properties" aria-label="报告配置表单">
        <h3>{{ panelTitle }}</h3>
        <Form v-if="selectedBlock || activeElement" layout="vertical">
          <template v-if="selectedBlock?.kind === 'cover'">
            <Form.Item label="封面名称">
              <Input aria-label="封面名称" :value="selectedBlock.title" @update:value="patchBlock({ title: $event })" />
            </Form.Item>
            <fieldset>
              <legend>封面信息</legend>
              <Form.Item label="单位">
                <Input aria-label="单位" :value="selectedBlock.unit" @update:value="patchBlock({ unit: $event })" />
              </Form.Item>
              <Form.Item label="报告人">
                <Input aria-label="报告人" :value="selectedBlock.author" @update:value="patchBlock({ author: $event })" />
              </Form.Item>
              <Form.Item label="时间">
                <DatePicker
                  class="report-full-width"
                  aria-label="时间"
                  placeholder="请选择时间"
                  value-format="YYYY-MM-DD"
                  :locale="zhCN.DatePicker"
                  :value="selectedBlock.date || undefined"
                  @update:value="patchBlock({ date: String($event ?? '') })"
                />
              </Form.Item>
            </fieldset>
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
            <div class="report-style-options">
              <Form.Item label="文字颜色">
                <input
                  type="color"
                  aria-label="文字颜色"
                  :value="selectedBlock.color"
                  @input="patchBlock({ color: inputValue($event) })"
                />
              </Form.Item>
              <Checkbox :checked="selectedBlock.bold" @update:checked="patchBlock({ bold: Boolean($event) })">加粗</Checkbox>
            </div>
          </template>
          <template v-else-if="activeMargin">
            <Form.Item label="文字">
              <Input v-model:value="activeMargin.text" :aria-label="`${panelTitle}文字`" />
            </Form.Item>
            <Form.Item label="文字大小（px）">
              <InputNumber
                class="report-full-width"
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
            <Form.Item label="文字大小（px）">
              <InputNumber
                class="report-full-width"
                :min="12"
                :max="120"
                :value="elements.watermark.size"
                @update:value="elements.watermark.size = Number($event ?? 48)"
              />
            </Form.Item>
            <Form.Item label="透明度（%）">
              <InputNumber
                class="report-full-width"
                :min="0"
                :max="100"
                :value="elements.watermark.opacity"
                @update:value="elements.watermark.opacity = Number($event ?? 15)"
              />
            </Form.Item>
            <Form.Item label="倾斜角度（°）">
              <InputNumber
                class="report-full-width"
                :min="-90"
                :max="90"
                :value="elements.watermark.angle"
                @update:value="elements.watermark.angle = Number($event ?? -30)"
              />
            </Form.Item>
          </template>
          <Form.Item v-else-if="activeElement === 'background'" label="报告背景颜色">
            <input v-model="elements.background.color" type="color" aria-label="报告背景颜色" />
          </Form.Item>
          <Button v-if="selectedBlock" danger @click="removeBlock">删除组件</Button>
        </Form>
        <p v-else class="report-config-hint">拖入或选中组件后可编辑设置。</p>
      </aside>
    </div>

    <div v-if="snapshot" ref="snapshotRoot" class="report-config-snapshot" aria-hidden="true" inert>
      <FormCreate :rule="snapshot.rules" :option="snapshot.options" disabled />
    </div>

    <Modal v-model:open="previewOpen" title="报告预览" width="min(1100px, 94vw)" :footer="null" @after-close="releasePreview">
      <Spin v-if="previewing" class="report-preview-status" />
      <p v-else-if="previewError" role="alert">{{ previewError }}</p>
      <iframe v-else-if="previewUrl" class="report-preview-frame" title="报告 PDF 预览" :src="previewUrl" />
      <p v-if="previewUrl"><a :href="previewUrl" download="报告.pdf">下载预览 PDF</a></p>
    </Modal>
  </section>
</template>

<script setup lang="ts" name="reportConfig">
import type { FormRule, Options } from "@form-create/ant-design-vue";
import { Collection, Document, Files, Minus, Notebook, Tickets } from "@element-plus/icons-vue";
import { SlateEditor, SlateTransforms, type IDomEditor, type SlateDescendant } from "@wangeditor/editor";
import { Editor, Toolbar } from "@wangeditor/editor-for-vue";
import {
  Button,
  Checkbox,
  Collapse,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Switch
} from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import { ElMessage } from "element-plus";
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from "vue";
import { loadFillableForm } from "@/views/form/customForm/api";
import { useBusinessFormRenderer } from "@/views/form/customForm/designer";
import { loadReport, previewReport, reportFileUrl, saveReport } from "./api";
import { captureReportCurves } from "./curveImage";
import {
  createReportNode,
  isEmptyParagraph,
  isReportNode,
  isReportPage,
  restoreReportPages,
  withoutTrailingEmptyParagraph,
  type ReportNode
} from "./editor";
import { snapshotForm } from "./formSnapshot";
import {
  createReportElements,
  REPORT_BLOCK_NAMES,
  REPORT_ELEMENT_NAMES,
  type BlockKind,
  type ElementKind,
  type MarginText,
  type ReportBlock
} from "./model";
import "@wangeditor/editor/dist/css/style.css";

const renderer = useBusinessFormRenderer();
const FormCreate = renderer.$form();
const palette = [
  { kind: "cover", icon: Notebook },
  { kind: "heading", icon: Collection },
  { kind: "paragraph", icon: Document },
  { kind: "page", icon: Files },
  { kind: "divider", icon: Minus },
  { kind: "form", icon: Tickets }
] as const;
const elementKinds = Object.keys(REPORT_ELEMENT_NAMES) as ElementKind[];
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

const openPanels = ref(["blocks", "elements"]);
const loading = ref(true);
const saving = ref(false);
const importing = ref(false);
const editor = shallowRef<IDomEditor>();
const initialContent = shallowRef<SlateDescendant[]>();
const canvas = ref<HTMLDivElement>();
const snapshotRoot = ref<HTMLDivElement>();
const snapshot = shallowRef<{ rules: FormRule[]; options: Options }>();
const elements = reactive(createReportElements());
const selectedBlock = shallowRef<ReportBlock>();
const activePageId = ref<string>();
const activeElement = ref<ElementKind>();
const savedFile = ref("");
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
const marginTextStyle = (item: MarginText) => ({ fontSize: `${item.size}px`, textAlign: item.align });
const watermarkStyle = computed(() => ({
  fontSize: `${elements.watermark.size}px`,
  opacity: elements.watermark.opacity / 100,
  transform: `translate(-50%, -50%) rotate(${elements.watermark.angle}deg)`
}));
const inputValue = (event: Event) => (event.target as HTMLInputElement).value;
const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

function toggleElement(kind: ElementKind, enabled: boolean) {
  elements[kind].enabled = enabled;
  if (enabled) selectElement(kind);
  else if (activeElement.value === kind) activeElement.value = undefined;
}

function selectElement(kind: ElementKind) {
  selectedBlock.value = undefined;
  activeElement.value = kind;
  highlightBlock();
}

function selectFromCanvas(event: MouseEvent) {
  const target = event.target as HTMLElement;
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

function findReportBlock(id: string | null | undefined) {
  const current = editor.value;
  if (!current || !id) return;
  for (const entry of SlateEditor.nodes<ReportNode>(current, {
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
  const id = selectedBlock.value?.id;
  if (id) {
    selectedBlock.value = findReportBlock(id)?.[0].block;
  }
  requestAnimationFrame(highlightBlock);
}

function patchBlock(patch: Partial<ReportBlock>) {
  const current = editor.value;
  const block = selectedBlock.value;
  const entry = findReportBlock(block?.id);
  if (!current || !block || !entry) return;
  const next = { ...block, ...patch } as ReportBlock;
  SlateTransforms.setNodes<ReportNode>(current, { block: next }, { at: entry[1], voids: true });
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

function startDrag(event: DragEvent, kind: BlockKind) {
  event.dataTransfer?.setData(dragType, kind);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
}

function allowDrop(event: DragEvent) {
  if (!event.dataTransfer?.types.includes(dragType)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
}

function dropBlock(event: DragEvent) {
  const kind = (event.dataTransfer?.getData(dragType) ?? "") as BlockKind;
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
  const pages = current.children.filter(isReportPage);
  const page = pages.find(node => event.clientY <= current.toDOMNode(node).getBoundingClientRect().bottom) ?? pages.at(-1);
  const position = page && { pageId: page.block.id, index: insertionIndex(current, page.children, event.clientY) };
  void addBlock(kind, position);
}

function insertionIndex(current: IDomEditor, children: SlateDescendant[], y: number) {
  const index = children.findIndex(node => {
    const bounds = current.toDOMNode(node).getBoundingClientRect();
    return y < bounds.top + bounds.height / 2;
  });
  return index === -1 ? children.length : index;
}

async function importForm() {
  const result = await loadFillableForm();
  if (!result) throw new Error("请先在自定义表单配置页保存表单");
  const { definition, entry } = result;
  const rules = renderer.parseJson(JSON.stringify(definition.rules));
  const [storedOptions] = renderer.parseJson(JSON.stringify([definition.options]));
  const options = storedOptions as Options;
  snapshot.value = {
    rules,
    options: { ...options, submitBtn: false, resetBtn: false, formData: { ...options.formData, ...entry?.values } }
  };
  try {
    await nextTick();
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const root = snapshotRoot.value;
    if (!root?.querySelector(".form-create")) throw new Error("自定义表单渲染失败");
    const curves = await captureReportCurves(root, entry?.curveQueries);
    const title = definition.options.formName;
    return { title: typeof title === "string" && title.trim() ? title : "自定义表单", html: snapshotForm(root, curves) };
  } finally {
    snapshot.value = undefined;
  }
}

function contentEnd(children: SlateDescendant[]) {
  return children.length - (isEmptyParagraph(children.at(-1)) ? 1 : 0);
}

async function addBlock(kind: BlockKind, position?: { pageId?: string; index: number }) {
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
    ElMessage.error(errorText(error, "添加报告组件失败"));
  } finally {
    if (kind === "form") importing.value = false;
  }
}

function getBody() {
  const current = editor.value;
  if (!current || (current.isEmpty() && !current.children.some(isReportNode))) return "";
  const body = current.getHtml();
  return isEmptyParagraph(current.children.at(-1)) ? withoutTrailingEmptyParagraph(body) : body;
}

async function save() {
  const body = getBody();
  const current = editor.value;
  if (saving.value || !current) return;
  if (!body) return ElMessage.warning("请先添加报告内容");
  saving.value = true;
  try {
    const result = await saveReport({ body, content: current.children, elements });
    savedFile.value = result.fileName;
    ElMessage.success("报告已保存为 PDF");
  } catch (error) {
    ElMessage.error(errorText(error, "保存报告失败"));
  } finally {
    saving.value = false;
  }
}

async function preview() {
  const body = getBody();
  if (previewing.value) return;
  if (!body) return ElMessage.warning("请先添加报告内容");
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
      Object.assign(elements, report.elements);
      initialContent.value = restoreReportPages(report.content as SlateDescendant[]);
      savedFile.value = report.fileName;
    }
  } catch (error) {
    ElMessage.error(errorText(error, "读取报告配置失败"));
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
