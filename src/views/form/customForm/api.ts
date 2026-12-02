import type { CurveQuery, CurveResult, FillableForm, FormDefinition, FormEntry, SavedFormEntry } from "./model";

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

export const loadFillableForm = async () => (await request<{ form: FillableForm | null }>("entry", "GET")).form;

export const saveFormEntry = (entry: FormEntry) => request<Pick<SavedFormEntry, "savedAt">>("entry", "POST", entry);

export const queryCurve = (query: CurveQuery) => request<CurveResult>("curve", "POST", query);
