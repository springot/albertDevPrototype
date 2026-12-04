import type {
  CurveQuery,
  CurveResult,
  FillableForm,
  FormDefinition,
  FormRecordInput,
  FormRecordSummary,
  SavedFormRecord
} from "./model";

async function request<T>(resource: string, method: "GET" | "POST", body?: unknown): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}mock/customForm/${resource}`, {
    method,
    ...(method === "POST" && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    throw new Error(result?.message || "本地服务不可用，请通过 npm run serve 启动项目");
  }
  return result as T;
}

export const loadForm = async () => (await request<{ definition: FormDefinition | null }>("definition", "GET")).definition;

export const saveForm = (definition: FormDefinition) => request<{ saved: true }>("definition", "POST", definition);

export const queryCurve = (query: CurveQuery) => request<CurveResult>("curve", "POST", query);

export const loadRecordForm = async () => (await request<{ form: FillableForm | null }>("entry?blank=1", "GET")).form;

export const loadFormRecords = async () => (await request<{ records: FormRecordSummary[] }>("records", "GET")).records;

export const loadFormRecord = async (id: string) =>
  (await request<{ record: SavedFormRecord }>(`record?id=${encodeURIComponent(id)}`, "GET")).record;

export const createFormRecord = async (entry: FormRecordInput) =>
  (await request<{ record: FormRecordSummary }>("records", "POST", entry)).record;
