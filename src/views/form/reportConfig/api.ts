import type { ReportDraft, ReportElements, SavedReport } from "./model";

type RenderReport = { body: string; elements: ReportElements };
const endpoint = `${import.meta.env.BASE_URL}mock/report`;

async function request(resource: string, body?: object) {
  const response = await fetch(`${endpoint}/${resource}`, {
    method: body ? "POST" : "GET",
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message ?? "本地报告服务不可用，请通过 npm run serve 启动项目");
  }
  return response;
}

export async function loadReport(): Promise<SavedReport | null> {
  const result = await (await request("draft")).json();
  return result.report;
}

export async function previewReport(report: RenderReport): Promise<Blob> {
  return (await request("preview", report)).blob();
}

export async function saveReport(report: ReportDraft & RenderReport): Promise<{ fileName: string }> {
  return (await request("save", report)).json();
}

export const reportFileUrl = (fileName: string) => `${endpoint}/file?name=${encodeURIComponent(fileName)}`;
