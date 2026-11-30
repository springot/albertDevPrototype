import dayjs, { type Dayjs } from "dayjs";
import type { GanttRow } from "./data";
import { getTaskIntervals } from "./task";

/** 三种周期共享日期坐标，时间条仅按截取后的整日定位。 */
export type TimelinePeriod = "day" | "week" | "month";

/** 表头、背景网格和进度条共同使用的时间列，结束边界不包含当天。 */
export interface CalendarColumn {
  key: string;
  label: string;
  groupKey: string;
  groupLabel: string;
  title: string;
  startOffset: number;
  endOffset: number;
  left: number;
  width: number;
  weekend: boolean;
  today: boolean;
}

/**
 * 定位日期提供最小展示窗口，再扩展到全部任务的起止日期，避免计划被固定窗口截断。
 * 周、月视图向所属周期边界对齐，表头和进度条始终使用同一完整范围。
 */
export function getCalendarRange(anchor: string, period: TimelinePeriod, tasks: readonly GanttRow[] = [], now = dayjs()) {
  const date = dayjs(anchor).startOf("day");
  let start = date;
  let end = date.add(13, "day");
  if (period === "week") {
    // 将周日为 0 的 day() 转换为周一为 0 的偏移，至少展示六周。
    start = date.subtract((date.day() + 6) % 7, "day");
    end = start.add(41, "day");
  } else if (period === "month") {
    start = date.startOf("month");
    end = start.add(3, "month").subtract(1, "day");
  }

  // 同时覆盖已加载的计划和任务，折叠计划不会缩短时间轴。
  tasks.forEach(task => {
    // 同时覆盖计划、实际时间；子任务即使晚于父任务完成也不会被裁掉。
    getTaskIntervals(task, now).forEach(interval => {
      const taskStart = interval.start.startOf("day");
      // 色段右边界不包含当天，减一天才是需要显示的最后一个日期。
      const taskEnd = interval.end.subtract(1, "day");
      if (taskStart.isBefore(start)) start = taskStart;
      if (taskEnd.isAfter(end)) end = taskEnd;
    });
  });
  if (period === "week") {
    start = start.subtract((start.day() + 6) % 7, "day");
    end = end.add(6 - ((end.day() + 6) % 7), "day");
  } else if (period === "month") {
    start = start.startOf("month");
    end = end.endOf("month").startOf("day");
  }
  return { start, end };
}

/** 按所选单位生成时间列，避免只改表头文字而保留底层逐日网格。 */
export function createCalendarColumns(period: TimelinePeriod, start: Dayjs, end: Dayjs, today: Dayjs): CalendarColumn[] {
  const widths: Record<TimelinePeriod, number> = { day: 42, week: 110, month: 170 };
  const limit = end.add(1, "day");
  const columns: CalendarColumn[] = [];
  let cursor = start;
  let left = 0;

  while (cursor.isBefore(limit)) {
    let next = cursor.add(1, "day");
    let label = `${cursor.date()}`;
    let groupKey = cursor.format("YYYY-MM");
    let groupLabel = cursor.format("YYYY年M月");

    if (period === "week") {
      // 同一自然周跨月时按月拆开，月末和下月月初各自归入对应月份的表头。
      const nextWeek = cursor.subtract((cursor.day() + 6) % 7, "day").add(1, "week");
      const nextMonth = cursor.startOf("month").add(1, "month");
      next = nextWeek.isBefore(nextMonth) ? nextWeek : nextMonth;
      const monthStart = cursor.startOf("month");
      const week = Math.floor((cursor.date() - 1 + ((monthStart.day() + 6) % 7)) / 7) + 1;
      label = `第${week}周`;
    } else if (period === "month") {
      groupKey = cursor.format("YYYY");
      groupLabel = `${groupKey}年`;
      next = cursor.add(1, "month");
      label = cursor.format("M月");
    }

    // 统一使用左闭右开区间，后续可以直接连续拼接并精确覆盖整个日期窗口。
    if (next.isAfter(limit)) next = limit;
    const startDate = cursor.format("YYYY-MM-DD");
    const endDate = next.subtract(1, "day").format("YYYY-MM-DD");
    // 跨月的不足一周列按天数缩放，最窄保留 64 像素，确保周次文字不会重叠。
    const width = period === "week" ? Math.max(64, (next.diff(cursor, "day") / 7) * widths.week) : widths[period];
    columns.push({
      key: startDate,
      label,
      groupKey,
      groupLabel,
      title: period === "day" ? startDate : `${startDate} 至 ${endDate}`,
      startOffset: cursor.diff(start, "day"),
      endOffset: next.diff(start, "day"),
      left,
      width,
      weekend: period === "day" && [0, 6].includes(cursor.day()),
      today: !today.isBefore(cursor) && today.isBefore(next)
    });
    left += width;
    cursor = next;
  }
  return columns;
}

/**
 * 将相对窗口起点的日偏移转换为像素位置；时间条传整日，今天标线传日格中心。
 * 各月天数不同，需要在所属列内插值，不能再统一乘以日格宽度。
 */
export function getTimelinePosition(dayOffset: number, columns: CalendarColumn[]): number {
  const column = columns.find(item => dayOffset < item.endOffset) || columns[columns.length - 1];
  if (!column) return 0;
  const fraction = (dayOffset - column.startOffset) / (column.endOffset - column.startOffset);
  return column.left + fraction * column.width;
}
