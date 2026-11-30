export type WorkStatus = 1 | 2 | 3;
export type RecordKind = "plan" | "task";
export type DiagramType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type PanelType =
  | "planStats"
  | "taskStats"
  | "taskTimeline"
  | "planTimeline"
  | "taskPeople"
  | "planPeople"
  | "taskPie"
  | "planPie";

export const STATUS_OPTIONS: { value: WorkStatus; label: string; color: string }[] = [
  { value: 1, label: "未开始", color: "#94a3b8" },
  { value: 2, label: "进行中", color: "#4c7cf3" },
  { value: 3, label: "已完成", color: "#20b486" }
];

export const PANEL_OPTIONS: {
  value: PanelType;
  diagramType: DiagramType;
  label: string;
  kind: RecordKind;
  chart: "stats" | "bar" | "pie";
  people?: boolean;
}[] = [
  { value: "planStats", diagramType: 1, label: "计划统计", kind: "plan", chart: "stats" },
  { value: "taskStats", diagramType: 2, label: "任务统计", kind: "task", chart: "stats" },
  { value: "taskTimeline", diagramType: 3, label: "任务状态分布图", kind: "task", chart: "bar" },
  { value: "planTimeline", diagramType: 4, label: "计划状态分布图", kind: "plan", chart: "bar" },
  { value: "taskPeople", diagramType: 5, label: "人员任务分布图", kind: "task", chart: "bar", people: true },
  { value: "planPeople", diagramType: 6, label: "人员计划分布图", kind: "plan", chart: "bar", people: true },
  { value: "taskPie", diagramType: 7, label: "任务占比图", kind: "task", chart: "pie" },
  { value: "planPie", diagramType: 8, label: "计划占比图", kind: "plan", chart: "pie" }
];

/** 每张面板独立提交的接口入参，开始和结束日期均为 YYYY-MM-DD。 */
export interface DiagramRequest {
  diagramType: DiagramType;
  startTime: string;
  endTime: string;
  statusList: WorkStatus[];
  peopleList: string[];
}

export interface StatusStatistic {
  status: WorkStatus;
  statusDesc: string;
  count: number;
  /** 后端已计算的百分数，例如 33.33 表示 33.33%，前端不再重新计算。 */
  percentage: number;
}

export interface DiagramCategory {
  category: string;
  total: number;
  statusStatistics: StatusStatistic[];
}

/** 响应中的 startTime、endTime 为 YYYY-MM-DD 日期字符串。 */
export interface DiagramResponse {
  diagramType: DiagramType;
  diagramDesc: string;
  startTime: string;
  endTime: string;
  total: number;
  statusStatistics: StatusStatistic[];
  categories: DiagramCategory[];
}

export interface PanelConfig {
  id: number;
  type: PanelType;
  request: DiagramRequest;
  response: DiagramResponse;
}

export function getPanelOption(type: PanelType) {
  return PANEL_OPTIONS.find(option => option.value === type)!;
}

/** 人员输入转名称列表：兼容中英文分隔符，去掉空项和重复名称。 */
export function parsePeopleList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[,，、;；\n]+/)
        .map(name => name.trim())
        .filter(Boolean)
    )
  ];
}

/** 只做图表数据映射：不筛选明细、不生成时间分组、不重算数量及占比。 */
export function getPanelData(response: DiagramResponse) {
  const counts = response.statusStatistics.map(statistic => ({
    value: statistic.status,
    label: statistic.statusDesc,
    color: STATUS_OPTIONS.find(option => option.value === statistic.status)!.color,
    count: statistic.count,
    percentage: statistic.percentage
  }));
  return {
    total: response.total,
    counts,
    // 保留接口中的顺序和零值分组；通过 status 编码匹配，避免依赖数组下标。
    categories: response.categories.map(group => group.category),
    series: counts.map(status => ({
      ...status,
      values: response.categories.map(group => {
        const statistic = group.statusStatistics.find(item => item.status === status.value);
        return { value: statistic?.count ?? 0, percentage: statistic?.percentage ?? 0, groupTotal: group.total };
      })
    }))
  };
}
