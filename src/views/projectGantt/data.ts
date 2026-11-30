/** 后端 ID 可为数字或字符串，内部行键同时包含节点类型和所属计划。 */
export type GanttTaskId = string | number;

/** 两级节点共用的时间字段，接口未填写时允许省略或为 null。 */
export interface ScheduleTimes {
  plannedStartTime?: string | null;
  plannedEndTime?: string | null;
  actualStartTime?: string | null;
  actualEndTime?: string | null;
}

/** 第二层任务，保持接口原始字段名。 */
export interface WorkOrderTask extends ScheduleTimes {
  id: GanttTaskId;
  taskTitle: string;
  taskCode: string;
  workResponsibleUserName: string;
  taskStatus: number;
}

/** 一条分页记录是一条计划，其下任务随计划一起加载。 */
export interface GanttPlan extends ScheduleTimes {
  id: GanttTaskId;
  title: string;
  planCode: string;
  responsibleUserName: string;
  planProgress?: number | null;
  actualProgress?: number | null;
  approvalStatus: number;
  workOrderTasks?: WorkOrderTask[] | null;
}

/** 后端确认的分页响应，不增加额外 data 包装层。 */
export interface GanttPage {
  pageNum: number;
  pageSize: number;
  total: number;
  totalPage: number;
  records: GanttPlan[];
}

/** 页面内部统一行，不汇总覆盖父计划的日期和进度。 */
export interface GanttRow extends ScheduleTimes {
  key: string;
  parentKey?: string;
  kind: "plan" | "task";
  depth: 0 | 1;
  name: string;
  code: string;
  owner: string;
  status: number;
  planProgress?: number | null;
  actualProgress?: number | null;
  hasChildren: boolean;
}

/** 每次真实发起 HTTP 请求读取对应页的本地 JSON；接后端时替换请求地址即可。 */
export async function fetchProjectGanttPage(pageNum: number, pageSize = 10): Promise<GanttPage> {
  const response = await fetch(
    `${import.meta.env.BASE_URL}mock/projectGantt/page-${pageNum}.json?pageNum=${pageNum}&pageSize=${pageSize}`
  );
  if (!response.ok) throw new Error(`计划加载失败（HTTP ${response.status}）`);
  const data = (await response.json()) as GanttPage;
  // 失败不推进页码，重试仍然获取同一页，避免丢失记录。
  // if (
  //   !data ||
  //   !Array.isArray(data.records) ||
  //   data.pageNum !== pageNum ||
  //   data.pageSize !== pageSize ||
  //   !Number.isInteger(data.total) ||
  //   data.total < 0 ||
  //   !Number.isInteger(data.totalPage) ||
  //   data.totalPage !== Math.ceil(data.total / pageSize) ||
  //   data.records.length > pageSize ||
  //   (pageNum < data.totalPage && data.records.length !== pageSize)
  // ) {
  //   throw new Error("计划接口分页数据格式不正确");
  // }
  return data;
}

/** 固定两级映射，计划与任务的编号、负责人和状态分别读取各自的字段。 */
export function toGanttRows(plans: readonly GanttPlan[]): GanttRow[] {
  return plans.flatMap(plan => {
    const key = `plan:${typeof plan.id}:${plan.id}`;
    const { plannedStartTime, plannedEndTime, actualStartTime, actualEndTime } = plan;
    const tasks = plan.workOrderTasks || [];
    const parent: GanttRow = {
      key,
      kind: "plan",
      depth: 0,
      name: plan.title,
      code: plan.planCode,
      owner: plan.responsibleUserName,
      status: plan.approvalStatus,
      plannedStartTime,
      plannedEndTime,
      actualStartTime,
      actualEndTime,
      planProgress: plan.planProgress,
      actualProgress: plan.actualProgress,
      hasChildren: tasks.length > 0
    };
    return [
      parent,
      ...tasks.map(
        (task): GanttRow => ({
          key: `${key}:task:${typeof task.id}:${task.id}`,
          parentKey: key,
          kind: "task",
          depth: 1,
          name: task.taskTitle,
          code: task.taskCode,
          owner: task.workResponsibleUserName,
          status: task.taskStatus,
          hasChildren: false,
          plannedStartTime: task.plannedStartTime,
          plannedEndTime: task.plannedEndTime,
          actualStartTime: task.actualStartTime,
          actualEndTime: task.actualEndTime
        })
      )
    ];
  });
}
