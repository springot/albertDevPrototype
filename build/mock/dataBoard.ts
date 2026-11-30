import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { IncomingMessage } from "node:http";
import type { Plugin } from "vite";
import {
  PANEL_OPTIONS,
  STATUS_OPTIONS,
  type DiagramRequest,
  type DiagramResponse,
  type RecordKind,
  type WorkStatus
} from "../../src/views/dataBoard/model";
import { DATE_FORMAT, parseBusinessDate } from "../../src/views/dataBoard/time";

interface MockRecord {
  kind: RecordKind;
  responsibleUserName: string;
  plannedStartTime: string;
  status: WorkStatus;
}

async function readRequest(req: IncomingMessage): Promise<DiagramRequest> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > 16 * 1024) throw new Error("请求参数过长");
    chunks.push(buffer);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as DiagramRequest | null;
  if (
    !body ||
    !PANEL_OPTIONS.some(option => option.diagramType === body.diagramType) ||
    typeof body.startTime !== "string" ||
    typeof body.endTime !== "string" ||
    !Array.isArray(body.statusList) ||
    !body.statusList.every(status => STATUS_OPTIONS.some(option => option.value === status)) ||
    !Array.isArray(body.peopleList) ||
    !body.peopleList.every(name => typeof name === "string")
  ) {
    throw new Error("看板请求参数格式不正确");
  }
  return body;
}

/** 模拟服务端统计。明细筛选、日期分组、数量和百分比计算都不在页面中进行。 */
export function createMockDiagram(request: DiagramRequest, records: readonly MockRecord[]): DiagramResponse {
  const option = PANEL_OPTIONS.find(item => item.diagramType === request.diagramType)!;
  const start = parseBusinessDate(request.startTime);
  const end = parseBusinessDate(request.endTime);
  if (!start || !end || start.isAfter(end)) throw new Error("日期范围不正确");
  const statuses = STATUS_OPTIONS.filter(item => request.statusList.includes(item.value));
  const people = request.peopleList.map(name => name.trim().toLocaleLowerCase()).filter(Boolean);
  // YYYY-MM-DD 可以直接比较，统计范围包含开始和结束两天。
  const filtered = records.filter(record => {
    return (
      record.kind === option.kind &&
      record.plannedStartTime >= request.startTime &&
      record.plannedStartTime <= request.endTime &&
      request.statusList.includes(record.status) &&
      (!people.length || people.some(name => record.responsibleUserName.toLocaleLowerCase().includes(name)))
    );
  });
  const summarize = (items: readonly MockRecord[]) =>
    statuses.map(status => {
      const count = items.filter(item => item.status === status.value).length;
      return {
        status: status.value,
        statusDesc: status.label,
        count,
        percentage: items.length ? Number(((count / items.length) * 100).toFixed(2)) : 0
      };
    });

  const groups = new Map<string, MockRecord[]>();
  const days = end.diff(start, "day");
  // 仅模拟服务端决定分组粒度；页面完全按响应 categories 绘制。
  const unit = days <= 31 ? "day" : days <= 730 ? "month" : "year";
  const format = unit === "day" ? DATE_FORMAT : unit === "month" ? "YYYY-MM" : "YYYY";
  if (option.chart === "bar" && !option.people) {
    for (let cursor = start.startOf(unit); !cursor.isAfter(end); cursor = cursor.add(1, unit)) {
      groups.set(cursor.format(format), []);
    }
  }
  if (option.chart === "bar") {
    filtered.forEach(record => {
      const key = option.people ? record.responsibleUserName || "未分配" : record.plannedStartTime.slice(0, format.length);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(record);
    });
  }
  return {
    diagramType: request.diagramType,
    diagramDesc: option.label,
    startTime: request.startTime,
    endTime: request.endTime,
    total: filtered.length,
    statusStatistics: summarize(filtered),
    categories: [...groups].map(([category, items]) => ({
      category,
      total: items.length,
      statusStatistics: summarize(items)
    }))
  };
}

/** npm run serve 时提供本地 POST 接口，不需要独立后端服务。 */
export function dataBoardMockPlugin(): Plugin {
  return {
    name: "vite-plugin-data-board-mock",
    apply: "serve",
    configureServer(server) {
      const { records } = JSON.parse(readFileSync(resolve(server.config.root, "public/mock/dataBoard/records.json"), "utf8"));
      const endpoint = `${server.config.base}mock/dataBoard/statistics`;
      server.middlewares.use(async (req, res, next) => {
        const pathname = new URL(req.url || "", "http://localhost").pathname;
        if (pathname !== endpoint) return next();
        res.setHeader("Content-Type", "application/json;charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("Allow", "POST");
          res.end(JSON.stringify({ message: "请使用 POST 请求" }));
          return;
        }
        try {
          const request = await readRequest(req);
          res.end(JSON.stringify(createMockDiagram(request, records)));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ message: "看板请求参数格式或日期范围不正确" }));
        }
      });
    }
  };
}
