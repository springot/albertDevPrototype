import type {
  FormConfiguration,
  FormDefinition,
  FormRecordInput,
  FormRecordSummary,
  SavedFormRecord
} from "./form/experimentFormModel";
import type { createReportElements } from "./report/experimentReportModel.js";

type ExperimentReportDraft = {
  content: unknown[];
  elements: ReturnType<typeof createReportElements>;
};

async function request<T>(resource: string, body?: unknown): Promise<T> {
  const response = await fetch(
    `${import.meta.env.BASE_URL}mock/experimentReport/${resource}`,
    body === undefined
      ? undefined
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    throw new Error(result?.message || "实验报告本地服务不可用，请通过 npm run serve 启动项目");
  }
  return result as T;
}

export const loadRecordForm = async () => (await request<{ form: FormConfiguration | null }>("definition")).form;
export const loadForm = async () => (await loadRecordForm())?.definition;
export const saveForm = (definition: FormDefinition) => request<{ saved: true }>("definition", definition);
export const loadFormRecords = async () => (await request<{ records: FormRecordSummary[] }>("records")).records;
export const loadFormRecord = async (id: string) =>
  (await request<{ record: SavedFormRecord }>(`record?id=${encodeURIComponent(id)}`)).record;
export const createFormRecord = async (entry: FormRecordInput) =>
  (await request<{ record: FormRecordSummary }>("records", entry)).record;
export const loadReport = async () => (await request<{ report: ExperimentReportDraft | null }>("draft")).report;
export const saveReport = (report: ExperimentReportDraft) => request<{ saved: true }>("draft", report);
