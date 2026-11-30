<template>
  <div ref="editorContainer" class="code-editor"></div>
</template>

<script setup lang="ts" name="ThreejsCodeEditor">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { basicSetup } from "codemirror";
import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { Annotation, EditorState, Prec, Transaction } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap } from "@codemirror/view";

const props = defineProps<{
  modelValue: string;
  exampleId: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
  run: [];
}>();

const editorContainer = ref<HTMLDivElement>();
const externalChange = Annotation.define<boolean>();
const exampleStates = new Map<string, EditorState>();
let editor: EditorView | undefined;
let currentExampleId = props.exampleId;

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    color: "#dbe4f0",
    backgroundColor: "#111827",
    fontSize: "13px"
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: "'Cascadia Code', 'SFMono-Regular', Consolas, monospace",
    lineHeight: "1.75"
  },
  ".cm-content": { padding: "16px 0", caretColor: "#93c5fd" },
  ".cm-line": { padding: "0 20px 0 12px" },
  ".cm-gutters": {
    padding: "0 4px",
    color: "#68788f",
    backgroundColor: "#111827",
    border: "none"
  },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "#192437" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "#29476b" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#93c5fd" },
  ".cm-panels": { backgroundColor: "#182235", color: "#dbe4f0" },
  ".cm-search": { padding: "8px" },
  ".cm-textfield": { backgroundColor: "#111827", borderColor: "#334155" }
});

function createState(document: string) {
  return EditorState.create({
    doc: document,
    extensions: [
      basicSetup,
      javascript(),
      editorTheme,
      oneDark,
      EditorView.lineWrapping,
      EditorState.tabSize.of(2),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: view => {
              if (view.composing || view.compositionStarted) return false;
              emit("run");
              return true;
            }
          },
          indentWithTab
        ])
      ),
      EditorView.contentAttributes.of({
        "aria-label": "JavaScript 代码编辑器",
        "aria-multiline": "true",
        "aria-description": "按 Ctrl 或 Command 加 Enter 运行代码。按 Escape，再按 Tab 可离开编辑器。",
        role: "textbox",
        spellcheck: "false"
      }),
      EditorView.updateListener.of(update => {
        if (update.docChanged && !update.transactions.some(transaction => transaction.annotation(externalChange))) {
          emit("update:modelValue", update.state.doc.toString());
        }
      })
    ]
  });
}

onMounted(() => {
  if (!editorContainer.value) return;
  currentExampleId = props.exampleId;
  editor = new EditorView({
    state: createState(props.modelValue),
    parent: editorContainer.value
  });
});

watch(
  () => [props.exampleId, props.modelValue] as const,
  ([exampleId, document]) => {
    if (!editor) return;

    if (exampleId !== currentExampleId) {
      exampleStates.set(currentExampleId, editor.state);
      currentExampleId = exampleId;
      const savedState = exampleStates.get(exampleId);
      editor.setState(savedState?.doc.toString() === document ? savedState : createState(document));
      return;
    }

    if (editor.state.doc.toString() !== document) {
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: document },
        annotations: [externalChange.of(true), Transaction.addToHistory.of(false)]
      });
    }
  }
);

onBeforeUnmount(() => {
  editor?.destroy();
  editor = undefined;
  exampleStates.clear();
});
</script>

<style scoped lang="scss">
.code-editor {
  flex: 1;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #111827;
}
</style>
