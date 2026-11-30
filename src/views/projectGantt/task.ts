import dayjs, { type Dayjs } from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import type { GanttRow, ScheduleTimes } from "./data";

// 接口仍保留原始值，展示和时间条计算统一截取日期后严格解析。
dayjs.extend(customParseFormat);

/** 图例和 G2 共用颜色，同一轨道内绿/红覆盖黑/蓝计划区间。 */
export const BAR_COLORS = { plan: "#202938", task: "#3978ec", execution: "#22a06b", overdue: "#e5484d" };
export interface TaskInterval {
  type: keyof typeof BAR_COLORS;
  /** 左闭右开：结束日期次日零点作为右边界，让结束当天占满一格。 */
  start: Dayjs;
  end: Dayjs;
}

/** 缺失值绝不交给日期库解析，避免 undefined 被误当成当前时间。 */
export function parseTaskDate(value?: string | null): Dayjs | undefined {
  if (!value?.trim()) return undefined;
  const date = dayjs(value.trim().slice(0, 10), "YYYY-MM-DD", true);
  return date.isValid() ? date : undefined;
}

/** 表格和 Tooltip 共用格式化方法，未提供的时间显示破折号。 */
export function formatTaskDate(value?: string | null): string {
  return parseTaskDate(value)?.format("YYYY-MM-DD") || "—";
}

/** 直接比较截取后的日期：同日不逾期，跨日差几天就逾期几天，不做四舍五入。 */
export function getOverdueDays(row: ScheduleTimes, now: Dayjs): number {
  const plannedEnd = parseTaskDate(row.plannedEndTime);
  const end = row.actualEndTime?.trim() ? parseTaskDate(row.actualEndTime) : now.startOf("day");
  if (!plannedEnd || !end?.isValid() || !end.isAfter(plannedEnd)) return 0;
  return end.diff(plannedEnd, "day");
}

/** 非逾期时展示接口原始状态，不根据时间推算替换计划审批或任务执行状态。 */
export function getTaskStatus(row: GanttRow): string {
  const labels = row.kind === "plan" ? ["未提交", "审批中", "已通过", "已驳回"] : ["未开始", "进行中", "已完成"];
  return labels[row.status] || "未知状态";
}

/** 0% 正常显示，缺失进度不冒充 0%。 */
export function formatProgress(value?: number | null): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value}%` : "—";
}

/**
 * 全部按日期生成同一轨道的区间：结束日期当天计入，逾期从计划结束次日开始。
 * 重叠优先级为红 > 绿 > 黑/蓝，先拆成不重叠的色段，避免依赖 G2 图形绘制顺序。
 * 不读取任何进度字段，时间条的范围与颜色完全由日期决定。
 */
export function getTaskIntervals(row: GanttRow, now: Dayjs): TaskInterval[] {
  const candidates: TaskInterval[] = [];
  const today = now.startOf("day");
  const plannedStart = parseTaskDate(row.plannedStartTime);
  const plannedEnd = parseTaskDate(row.plannedEndTime);
  if (plannedStart && plannedEnd && !plannedEnd.isBefore(plannedStart)) {
    candidates.push({ type: row.kind, start: plannedStart, end: plannedEnd.add(1, "day") });
  }
  const actualStart = parseTaskDate(row.actualStartTime);
  const actualEnd = row.actualEndTime?.trim() ? parseTaskDate(row.actualEndTime) : today;
  if (actualStart && actualEnd && !actualEnd.isBefore(actualStart) && !actualStart.isAfter(today)) {
    let greenEnd = actualEnd.isAfter(today) ? today : actualEnd;
    if (plannedEnd && greenEnd.isAfter(plannedEnd)) greenEnd = plannedEnd;
    if (!greenEnd.isBefore(actualStart)) candidates.push({ type: "execution", start: actualStart, end: greenEnd.add(1, "day") });
  }
  if (plannedEnd && actualEnd?.isAfter(plannedEnd)) {
    candidates.push({ type: "overdue", start: plannedEnd.add(1, "day"), end: actualEnd.add(1, "day") });
  }

  // 以所有日期边界分段，后加入的红/绿色优先覆盖先加入的计划底色。
  const boundaries = [...new Set(candidates.flatMap(item => [item.start.valueOf(), item.end.valueOf()]))].sort((a, b) => a - b);
  const intervals: TaskInterval[] = [];
  const priority = [...candidates].reverse();
  for (let index = 0; index < boundaries.length - 1; index++) {
    const start = dayjs(boundaries[index]);
    const end = dayjs(boundaries[index + 1]);
    const segment = priority.find(item => !item.start.isAfter(start) && !item.end.isBefore(end));
    if (!segment) continue;
    const last = intervals[intervals.length - 1];
    if (last?.type === segment.type && last.end.isSame(start)) last.end = end;
    else intervals.push({ type: segment.type, start, end });
  }
  return intervals;
}

/**
 * 仅根据当前任务的四个时间字段估算时间进度，不读取 children。
 * 进行中：已历时间 / 计划工期 × 100，向下取整，最高为 99；有效完工记录返回 100。
 * 未开始返回 0；无效日期、非正计划工期、实际时间顺序错误或实际时间晚于统计时刻返回 null。
 * 采用连续时间差，不扣除周末、节假日或暂停时间；此值不能代表真实工作完成率。
 * @param task 接口中的四个起止时间字段，格式为 YYYY-MM-DD HH:mm:ss，使用同一业务时区。
 * @param now 统计时刻，默认当前时间；传入固定值可用于历史统计和验证。
 */
export function calculateTimeProgress(
  task: { planStart: string; planEnd: string; actualStart?: string | null; actualEnd?: string | null },
  now: Dayjs = dayjs()
): number | null {
  const format = "YYYY-MM-DD HH:mm:ss";
  const planStart = dayjs(task.planStart, format, true);
  const planEnd = dayjs(task.planEnd, format, true);
  // 时间戳差保留时分秒精度，避免按整天取差导致同日任务工期变为零。
  const duration = planEnd.valueOf() - planStart.valueOf();
  if (!now.isValid() || !planStart.isValid() || !planEnd.isValid() || duration <= 0) return null;

  // 空字符串、null 和省略字段均表示未提供；非空但格式错误的时间需要明确报为不可计算。
  const actualStartValue = task.actualStart?.trim();
  const actualEndValue = task.actualEnd?.trim();
  const actualStart = actualStartValue ? dayjs(actualStartValue, format, true) : undefined;
  const actualEnd = actualEndValue ? dayjs(actualEndValue, format, true) : undefined;
  if ((actualStart && !actualStart.isValid()) || (actualEnd && !actualEnd.isValid())) return null;
  // 单独出现实际结束时间属于不完整记录，不能把它当成正常未开始或已完成任务。
  if (!actualStart) return actualEnd ? null : 0;
  if (actualStart.isAfter(now)) return null;
  if (actualEnd) {
    if (actualEnd.isBefore(actualStart) || actualEnd.isAfter(now)) return null;
    return 100;
  }

  const elapsed = now.valueOf() - actualStart.valueOf();
  // 99 是避免将延期但未完工任务显示为已完成的约定，并非对真实完成率的校正。
  return Math.min(99, Math.max(0, Math.floor((elapsed / duration) * 100)));
}
