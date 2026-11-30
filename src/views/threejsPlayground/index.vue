<template>
  <div class="playground">
    <header class="playground-header">
      <div class="page-heading">
        <div class="page-logo">
          <el-icon :size="25"><Box /></el-icon>
        </div>
        <div>
          <h1>Three.js <span>Playground</span></h1>
          <p>从概念到画面，在代码中探索 3D 世界</p>
        </div>
      </div>
      <a class="docs-link" href="https://threejs.org/manual/zh/" target="_blank" rel="noopener noreferrer">
        Three.js 文档 <el-icon><TopRight /></el-icon>
      </a>
    </header>

    <div class="workspace">
      <aside class="concept-panel">
        <div class="concept-heading">
          <h2>核心概念</h2>
          <span>{{ examples.length }}</span>
        </div>
        <div class="concept-search">
          <el-input v-model="search" placeholder="搜索概念…" aria-label="搜索核心概念" :prefix-icon="Search" clearable />
        </div>
        <nav class="concept-list" aria-label="Three.js 核心概念">
          <section v-for="group in filteredGroups" :key="group.name" class="concept-group">
            <h3>{{ group.name }}</h3>
            <button
              v-for="example in group.items"
              :key="example.id"
              type="button"
              class="concept-item"
              :class="{ selected: selectedId === example.id }"
              :aria-current="selectedId === example.id ? 'true' : undefined"
              @click="selectExample(example.id)"
            >
              <span class="concept-number">{{ String(examples.indexOf(example) + 1).padStart(2, "0") }}</span>
              <span class="concept-label">
                <strong>{{ example.title }}</strong>
                <small>{{ example.englishTitle }}</small>
              </span>
              <span v-if="isModified(example)" class="draft-dot" title="已修改" aria-label="已修改"></span>
              <el-icon v-else-if="selectedId === example.id" class="concept-arrow"><ArrowRight /></el-icon>
            </button>
          </section>
          <div v-if="!filteredGroups.length" class="empty-search">没有匹配的概念，换个关键词试试。</div>
        </nav>
        <div class="learning-note">
          <el-icon><Reading /></el-icon><span>选择概念 → 编辑代码 → 运行预览</span>
        </div>
      </aside>

      <section class="editor-panel" aria-label="代码编辑区域">
        <header class="panel-heading editor-heading">
          <div class="panel-title">
            <span class="js-badge">JS</span>
            <h2>{{ selected.id }}.js</h2>
            <span v-if="isModified(selected)" class="editor-draft" title="已修改示例"></span>
          </div>
          <el-button text :icon="RefreshLeft" title="恢复当前概念的默认代码" @click="resetExample">重置</el-button>
        </header>
        <div class="example-intro">
          <div>
            <span class="eyebrow">{{ selected.englishTitle }}</span>
            <h3>{{ selected.title }}</h3>
          </div>
          <p>{{ selected.description }}</p>
        </div>
        <CodeEditor :model-value="code" :example-id="selectedId" @update:model-value="updateCode" @run="runCode" />
        <footer class="editor-footer">
          <span>{{ code.split("\n").length }} 行 · JavaScript</span>
          <span :class="{ 'storage-warning': storageUnavailable }">{{ saveMessage }}</span>
        </footer>
      </section>

      <section class="preview-panel" aria-label="运行效果">
        <header class="panel-heading preview-heading">
          <div class="panel-title">
            <el-icon><Monitor /></el-icon>
            <h2>运行效果</h2>
          </div>
          <span class="preview-status" :class="status" role="status"><i></i>{{ statusText }}</span>
        </header>
        <div class="preview-toolbar">
          <el-checkbox v-model="autoRun" aria-label="自动运行">自动运行</el-checkbox>
          <el-button type="primary" :icon="VideoPlay" title="运行代码（Ctrl / ⌘ + Enter）" @click="runCode">
            运行 <span class="run-shortcut">⌘ / Ctrl ↵</span>
          </el-button>
        </div>
        <div class="preview-viewport">
          <iframe
            v-if="previewDocument"
            :key="runId"
            ref="previewFrame"
            title="Three.js 运行预览"
            sandbox="allow-scripts"
            :srcdoc="previewDocument"
          ></iframe>
          <div v-if="status === 'loading'" class="preview-overlay loading-overlay">
            <span class="loading-ring"></span>
            <p>正在创建场景…</p>
          </div>
          <div v-if="status === 'error'" class="preview-overlay error-overlay" role="alert">
            <el-icon :size="26"><Warning /></el-icon>
            <h3>代码运行出错</h3>
            <pre>{{ errorMessage }}</pre>
            <p>修改代码后，点击「运行」重试。</p>
          </div>
          <span v-if="status === 'ready'" class="fps-counter">{{ fps || "—" }} <small>FPS</small></span>
          <span v-if="hasPendingChanges && status !== 'loading'" class="pending-badge">代码已修改，等待运行</span>
        </div>
        <div class="experiment-note">
          <span class="eyebrow">动手试试</span>
          <p>{{ selected.hint }}</p>
        </div>
        <details class="runtime-help">
          <summary>代码中可以使用什么？</summary>
          <p>
            <code>THREE</code> 已加载。用 <code>mount({ scene, camera, renderer })</code> 挂载场景，用
            <code>onFrame(({ time, delta }) => {})</code> 更新动画（单位：秒）。容器和尺寸可通过
            <code>container / width / height</code> 访问。
          </p>
        </details>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts" name="threejsPlayground">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from "vue";
import { ArrowRight, Box, Monitor, Reading, RefreshLeft, Search, TopRight, VideoPlay, Warning } from "@element-plus/icons-vue";
import CodeEditor from "./CodeEditor.vue";
import { examples, type PlaygroundExample } from "./examples";
import { createPreviewDocument } from "./runtime";

const STORAGE_KEY = "albert-dev-prototype-threejs-playground-v1";
const drafts = reactive<Record<string, string>>({});
const selectedId = ref(examples[0].id);
const search = ref("");
const autoRun = ref(false);
const storageUnavailable = ref(false);
const saving = ref(false);
const previewFrame = ref<HTMLIFrameElement>();
const previewDocument = ref("");
const runId = ref("");
const status = ref<"loading" | "ready" | "error" | "idle">("idle");
const errorMessage = ref("");
const fps = ref(0);
const lastRunCode = ref("");
let active = false;
let runSequence = 0;
let autoRunTimer: ReturnType<typeof setTimeout> | undefined;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let loadTimer: ReturnType<typeof setTimeout> | undefined;

try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  if (stored && typeof stored === "object") {
    for (const example of examples) {
      if (typeof stored.drafts?.[example.id] === "string") drafts[example.id] = stored.drafts[example.id];
    }
    if (examples.some(example => example.id === stored.selectedId)) selectedId.value = stored.selectedId;
  }
} catch {
  storageUnavailable.value = true;
}

const selected = computed(() => examples.find(example => example.id === selectedId.value) || examples[0]);
const code = computed(() => drafts[selectedId.value] ?? selected.value.code);
const hasPendingChanges = computed(() => code.value !== lastRunCode.value);
const isModified = (example: PlaygroundExample) => drafts[example.id] !== undefined && drafts[example.id] !== example.code;
const saveMessage = computed(() =>
  storageUnavailable.value ? "仅保留在当前页面" : saving.value ? "正在保存…" : "草稿保存在本机"
);
const statusText = computed(() => ({ idle: "待运行", loading: "启动中", ready: "运行中", error: "运行出错" })[status.value]);
const filteredGroups = computed(() => {
  const query = search.value.trim().toLowerCase();
  const groups = new Map<string, PlaygroundExample[]>();
  for (const example of examples) {
    if (query && !`${example.title} ${example.englishTitle} ${example.group}`.toLowerCase().includes(query)) continue;
    if (!groups.has(example.group)) groups.set(example.group, []);
    groups.get(example.group)!.push(example);
  }
  return Array.from(groups, ([name, items]) => ({ name, items }));
});

function saveDrafts() {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ selectedId: selectedId.value, drafts }));
    storageUnavailable.value = false;
  } catch {
    storageUnavailable.value = true;
  }
  saving.value = false;
}

function updateCode(value: string) {
  drafts[selectedId.value] = value;
  saving.value = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveDrafts, 300);
  scheduleAutoRun();
}

function scheduleAutoRun() {
  clearTimeout(autoRunTimer);
  if (autoRun.value && active) autoRunTimer = setTimeout(runCode, 900);
}

function selectExample(id: string) {
  if (id === selectedId.value) return;
  selectedId.value = id;
  saveDrafts();
  runCode();
}

function resetExample() {
  delete drafts[selectedId.value];
  saveDrafts();
  runCode();
}

function disposePreview() {
  clearTimeout(loadTimer);
  previewFrame.value?.contentWindow?.postMessage({ source: "threejs-playground", type: "dispose", runId: runId.value }, "*");
}

function runCode() {
  if (!active) return;
  clearTimeout(autoRunTimer);
  disposePreview();
  runId.value = `${Date.now()}-${++runSequence}`;
  lastRunCode.value = code.value;
  fps.value = 0;
  errorMessage.value = "";
  status.value = "loading";
  previewDocument.value = createPreviewDocument(code.value, runId.value);
  loadTimer = setTimeout(() => {
    if (status.value === "loading") {
      status.value = "error";
      errorMessage.value = "场景启动超时。请检查代码是否调用 mount()，或重置示例后重试。";
    }
  }, 15000);
}

function handleMessage(event: MessageEvent) {
  const message = event.data;
  if (
    event.source !== previewFrame.value?.contentWindow ||
    !message ||
    message.source !== "threejs-playground" ||
    message.runId !== runId.value
  )
    return;
  if (message.type === "ready") {
    clearTimeout(loadTimer);
    status.value = "ready";
  } else if (message.type === "error") {
    clearTimeout(loadTimer);
    status.value = "error";
    errorMessage.value = typeof message.message === "string" ? message.message : "场景运行失败";
  } else if (message.type === "stats" && typeof message.fps === "number") {
    fps.value = Math.max(0, Math.round(message.fps));
  }
}

function activate() {
  if (active) return;
  active = true;
  runCode();
}

function deactivate() {
  active = false;
  clearTimeout(autoRunTimer);
  disposePreview();
  previewDocument.value = "";
  saveDrafts();
}

watch(autoRun, scheduleAutoRun);
onMounted(() => {
  window.addEventListener("message", handleMessage);
  activate();
});
onActivated(activate);
onDeactivated(deactivate);
onBeforeUnmount(() => {
  deactivate();
  window.removeEventListener("message", handleMessage);
});
</script>

<style scoped lang="scss">
@import "./index.scss";
</style>
