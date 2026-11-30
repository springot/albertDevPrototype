import { PANEL_OPTIONS, STATUS_OPTIONS, type DiagramRequest, type DiagramResponse, type StatusStatistic } from "./model";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isStatistics(value: unknown): value is StatusStatistic[] {
  return (
    Array.isArray(value) &&
    value.every(
      item =>
        isObject(item) &&
        STATUS_OPTIONS.some(option => option.value === item.status) &&
        typeof item.statusDesc === "string" &&
        isCount(item.count) &&
        typeof item.percentage === "number" &&
        Number.isFinite(item.percentage) &&
        item.percentage >= 0 &&
        item.percentage <= 100
    )
  );
}

/** 校验接口结构，不通过求和或 count/total 覆盖接口提供的统计值。 */
export function isDiagramResponse(value: unknown): value is DiagramResponse {
  return (
    isObject(value) &&
    PANEL_OPTIONS.some(option => option.diagramType === value.diagramType) &&
    typeof value.diagramDesc === "string" &&
    typeof value.startTime === "string" &&
    typeof value.endTime === "string" &&
    isCount(value.total) &&
    isStatistics(value.statusStatistics) &&
    Array.isArray(value.categories) &&
    value.categories.every(
      group =>
        isObject(group) && typeof group.category === "string" && isCount(group.total) && isStatistics(group.statusStatistics)
    )
  );
}

/** 本地 Vite 模拟接口；接入真实后端时替换此处请求地址即可。 */
export async function fetchDiagram(request: DiagramRequest): Promise<DiagramResponse> {
  const response = await fetch(`${import.meta.env.BASE_URL}mock/dataBoard/statistics`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request)
  });
  if (!response.ok) throw new Error("看板数据加载失败，请重试");
  const data: unknown = await response.json();
  if (!isDiagramResponse(data) || data.diagramType !== request.diagramType) {
    throw new Error("看板数据格式不正确，请检查接口响应");
  }
  return data;
}
