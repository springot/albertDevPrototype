import type {
  FormConfiguration,
  FormDefinition,
  FormRecordInput,
  FormRecordSummary,
  SavedFormRecord
} from "./form/experimentFormModel.js";
import type { createReportElements } from "./report/experimentReportModel.js";

export interface ApprovalNodeEntry {
  name: string;
  date: string;
}

export interface ApprovalNodeItem {
  label: string;
  entries: ApprovalNodeEntry[];
}

export interface ReportApprovalItem {
  approver: string;
  date: string;
}

export interface RecordApprovalData {
  approvalNodes: ApprovalNodeItem[];
  approvals: ReportApprovalItem[];
}

export type ExperimentReportDraft = {
  content: unknown[];
  elements: ReturnType<typeof createReportElements>;
};

export interface ExperimentReportDataSource {
  loadForm(): Promise<FormConfiguration | null>;
  saveForm(definition: FormDefinition): Promise<void>;
  listRecords(): Promise<FormRecordSummary[]>;
  getRecord(id: string): Promise<SavedFormRecord>;
  createRecord(entry: FormRecordInput): Promise<FormRecordSummary>;
  loadReport(): Promise<ExperimentReportDraft | null>;
  saveReport(report: ExperimentReportDraft): Promise<void>;
  getRecordApproval?(id: string): Promise<RecordApprovalData>;
}

export function createHttpExperimentReportDataSource(baseUrl: string): ExperimentReportDataSource {
  const endpoint = baseUrl.replace(/\/+$/, "");

  async function request<T>(resource: string, body?: unknown): Promise<T> {
    const response = await fetch(
      `${endpoint}/${resource}`,
      body === undefined
        ? undefined
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    );
    const result = await response.json().catch(() => null);
    if (!response.ok || result === null) {
      throw new Error(result?.message || "实验报告服务不可用");
    }
    return result as T;
  }

  return {
    loadForm: async () => (await request<{ form: FormConfiguration | null }>("definition")).form,
    async saveForm(definition) {
      await request("definition", definition);
    },
    listRecords: async () => (await request<{ records: FormRecordSummary[] }>("records")).records,
    getRecord: async id => (await request<{ record: SavedFormRecord }>(`record?id=${encodeURIComponent(id)}`)).record,
    createRecord: async entry => (await request<{ record: FormRecordSummary }>("records", entry)).record,
    loadReport: async () => (await request<{ report: ExperimentReportDraft | null }>("draft")).report,
    async saveReport(report) {
      await request("draft", report);
    },
    getRecordApproval: async id => await request<RecordApprovalData>(`approval?id=${encodeURIComponent(id)}`)
  };
}
