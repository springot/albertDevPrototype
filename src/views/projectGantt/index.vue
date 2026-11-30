<template>
  <div class="card gantt-page">
    <!-- 表单仅保留三种周期，所有时间列与进度条共用该选择。 -->
    <header class="page-heading">
      <div>
        <h2>项目甘特图</h2>
        <p>计划与任务的排期、执行及逾期情况</p>
      </div>
      <el-form class="gantt-filters" inline @submit.prevent>
        <el-form-item label="周期选择">
          <el-radio-group v-model="period" aria-label="周期选择">
            <el-radio-button value="day">按天</el-radio-button>
            <el-radio-button value="week">按周</el-radio-button>
            <el-radio-button value="month">按月</el-radio-button>
          </el-radio-group>
        </el-form-item>
      </el-form>
    </header>
    <section class="schedule-toolbar">
      <div class="schedule-heading">
        <strong>项目计划</strong><span class="task-count">已加载 {{ plans.length }} / {{ total }} 条计划</span>
        <span class="schedule-range">{{ range.start.format("YYYY.MM.DD") }} — {{ range.end.format("YYYY.MM.DD") }}</span>
      </div>
      <div class="legend" aria-label="进度条图例">
        <span v-for="item in legends" :key="item.label"><i :style="{ background: item.color }" />{{ item.label }}</span>
        <span><i class="today-color" />今天</span>
      </div>
    </section>
    <el-alert v-if="chartError" :title="chartError" type="error" :closable="false" show-icon />
    <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" show-icon />
    <!-- 两侧共用滚动容器，行、表头、画布共用行高和列宽，避免异步追加后错位。 -->
    <div
      ref="scrollContainer"
      v-loading="loading && !plans.length"
      class="gantt-scroll"
      tabindex="0"
      aria-label="计划任务及时间进度，可横向滚动"
      :style="tableStyle"
      element-loading-text="正在加载计划…"
    >
      <div class="gantt-table" :style="{ width: `${LEFT_WIDTH + timelineWidth}px` }">
        <div class="gantt-header">
          <div class="task-head task-columns" role="row">
            <div class="name-head" role="columnheader">
              任务名称 <button class="tree-toggle-all" @click="toggleAll">{{ allCollapsed ? "展开全部" : "收起全部" }}</button>
            </div>
            <div role="columnheader">计划开始时间</div>
            <div role="columnheader">计划结束时间</div>
            <div role="columnheader">责任人</div>
          </div>
          <div class="calendar-header">
            <div class="period-groups">
              <div v-for="group in calendarGroups" :key="group.key" class="period-group" :style="{ width: `${group.width}px` }">
                <span>{{ group.label }}</span>
              </div>
            </div>
            <div class="calendar-columns">
              <div
                v-for="column in calendarColumns"
                :key="column.key"
                class="calendar-cell"
                :class="{ weekend: column.weekend, today: column.today }"
                :title="column.title"
                :style="{ width: `${column.width}px` }"
              >
                {{ column.label }}
              </div>
            </div>
          </div>
        </div>
        <div v-if="visibleRows.length" class="gantt-body">
          <!-- 第一层计划、第二层任务；只控制计划折叠，不增加第三层。 -->
          <div
            class="task-tree"
            role="treegrid"
            aria-label="计划与任务"
            :aria-rowcount="visibleRows.length + 1"
            aria-colcount="4"
          >
            <div
              v-for="row in visibleRows"
              :key="row.key"
              class="task-row task-columns"
              :class="{ 'plan-row': row.kind === 'plan' }"
              role="row"
              :aria-level="row.depth + 1"
              :aria-expanded="row.hasChildren ? !collapsed.has(row.key) : undefined"
              :data-row-key="row.key"
              :data-kind="row.kind"
            >
              <div class="task-name" role="gridcell" :style="{ paddingLeft: `${12 + row.depth * 22}px` }" :title="row.name">
                <button
                  v-if="row.hasChildren"
                  class="tree-expander"
                  :aria-label="`${collapsed.has(row.key) ? '展开' : '收起'}${row.name}`"
                  :aria-expanded="!collapsed.has(row.key)"
                  @click="togglePlan(row.key)"
                >
                  <el-icon :class="{ expanded: !collapsed.has(row.key) }"><ArrowRight /></el-icon>
                </button>
                <span v-else class="leaf-marker" />
                <span class="node-kind" :class="row.kind">{{ row.kind === "plan" ? "计划" : "任务" }}</span>
                <span class="task-name-text">{{ row.name }}</span>
              </div>
              <div
                v-for="field in ['plannedStartTime', 'plannedEndTime'] as const"
                :key="field"
                class="date-cell"
                role="gridcell"
                :title="formatTaskDate(row[field])"
              >
                <span>{{ formatTaskDate(row[field]) }}</span>
              </div>
              <div class="owner-cell" role="gridcell">{{ row.owner || "—" }}</div>
            </div>
          </div>
          <div class="timeline-body" :style="{ width: `${timelineWidth}px`, height: `${visibleRows.length * ROW_HEIGHT}px` }">
            <div class="calendar-background">
              <div
                v-for="column in calendarColumns"
                :key="column.key"
                class="background-column"
                :class="{ weekend: column.weekend }"
                :style="{ width: `${column.width}px` }"
              />
            </div>
            <div class="timeline-grid">
              <div v-for="row in visibleRows" :key="row.key" class="timeline-row" :class="{ 'plan-row': row.kind === 'plan' }" />
            </div>
            <GanttTimeline
              :rows="visibleRows"
              :start="range.start.format('YYYY-MM-DD')"
              :days="rangeDays"
              :columns="calendarColumns"
              :width="timelineWidth"
              :row-height="ROW_HEIGHT"
              :now="now.format('YYYY-MM-DD')"
              @error="chartError = $event"
            />
            <!-- 黄色标线横穿所有进度条，用当天在周期列内的实际位置定位。 -->
            <div v-if="todayOffset >= 0 && todayOffset < rangeDays" class="today-line" :style="{ left: `${todayPosition}px` }">
              <span>今天</span>
            </div>
          </div>
        </div>
      </div>
      <div v-if="!loading && !plans.length && !loadError" class="empty-state"><el-empty description="暂无计划" /></div>
    </div>
    <!-- 分页按计划计数；下一页追加，保持已加载节点的展开状态和滚动位置。 -->
    <footer class="gantt-footer">
      <span class="chart-hint">同一时间条显示计划、执行及逾期；横向滚动查看完整日期范围</span>
      <el-button v-if="hasMore || loadError" :loading="loading" :disabled="loading" @click="loadMore">{{
        loadError ? "重新加载" : "加载更多"
      }}</el-button>
      <span v-else class="all-loaded">已全部加载，共 {{ total }} 条计划</span>
    </footer>
  </div>
</template>

<script setup lang="ts" name="projectGantt">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import dayjs from "dayjs";
import { ArrowRight } from "@element-plus/icons-vue";
import GanttTimeline from "./GanttTimeline.vue";
import { fetchProjectGanttPage, toGanttRows, type GanttPlan } from "./data";
import { createCalendarColumns, getCalendarRange, getTimelinePosition, type TimelinePeriod } from "./calendar";
import { BAR_COLORS, formatTaskDate } from "./task";

// 必须与 SCSS 中四列宽度之和一致；DOM 和 G2 同时使用该行高。
const LEFT_WIDTH = 610;
const ROW_HEIGHT = 52;
const PAGE_SIZE = 10;
const tableStyle = { "--left-width": `${LEFT_WIDTH}px`, "--row-height": `${ROW_HEIGHT}px` };
const plans = ref<GanttPlan[]>([]);
const pageNum = ref(0);
const total = ref(0);
const totalPage = ref(1);
const loading = ref(false);
const loadError = ref("");
const chartError = ref("");
const period = ref<TimelinePeriod>("month");
const collapsed = ref(new Set<string>());
const scrollContainer = ref<HTMLDivElement>();
// 统一使用当天日期；按分钟检查跨日，仅在日期变化后更新图表。
const now = ref(dayjs().startOf("day"));
const today = computed(() => now.value.startOf("day"));
const timer = setInterval(() => {
  const currentDay = dayjs().startOf("day");
  if (!currentDay.isSame(now.value, "day")) now.value = currentDay;
}, 60_000);
onUnmounted(() => clearInterval(timer));
const legends = [
  { label: "计划排期", color: BAR_COLORS.plan },
  { label: "任务排期", color: BAR_COLORS.task },
  { label: "实际执行", color: BAR_COLORS.execution },
  { label: "逾期", color: BAR_COLORS.overdue }
];
const allRows = computed(() => toGanttRows(plans.value));
const visibleRows = computed(() => allRows.value.filter(row => !row.parentKey || !collapsed.value.has(row.parentKey)));
const hasMore = computed(() => pageNum.value < totalPage.value && (pageNum.value === 0 || plans.value.length < total.value));
const allCollapsed = computed(() => {
  const parents = allRows.value.filter(row => row.hasChildren);
  return parents.length > 0 && parents.every(row => collapsed.value.has(row.key));
});
/** 操作新 Set，保持 Vue 对展开状态的响应式更新。 */
const togglePlan = (key: string) => {
  const next = new Set(collapsed.value);
  next.has(key) ? next.delete(key) : next.add(key);
  collapsed.value = next;
};
const toggleAll = () => {
  collapsed.value = allCollapsed.value ? new Set() : new Set(allRows.value.filter(row => row.hasChildren).map(row => row.key));
};
// 使用全部已加载行而非展开行计算日期范围，折叠不应导致时间条缩放。
const range = computed(() => getCalendarRange(today.value.format("YYYY-MM-DD"), period.value, allRows.value, now.value));
const rangeDays = computed(() => range.value.end.diff(range.value.start, "day") + 1);
const calendarColumns = computed(() => createCalendarColumns(period.value, range.value.start, range.value.end, today.value));
const calendarGroups = computed(() => {
  const groups: { key: string; label: string; width: number }[] = [];
  for (const column of calendarColumns.value) {
    const last = groups[groups.length - 1];
    if (last?.key === column.groupKey) last.width += column.width;
    else groups.push({ key: column.groupKey, label: column.groupLabel, width: column.width });
  }
  return groups;
});
const timelineWidth = computed(() => calendarColumns.value.reduce((sum, col) => sum + col.width, 0));
const todayOffset = computed(() => today.value.diff(range.value.start, "day"));
const todayPosition = computed(() => getTimelinePosition(todayOffset.value + 0.5, calendarColumns.value));
/** 将今天附近的时间条带入可视区，不改变数据或计划范围。 */
const locateToday = () => {
  if (scrollContainer.value) scrollContainer.value.scrollLeft = Math.max(0, todayPosition.value - 90);
};
watch(period, () => void nextTick(locateToday));
/** 单次只请求下一页，失败保留已加载数据和页码，禁止并发重复追加。 */
const loadMore = async () => {
  if (loading.value || !hasMore.value) return;
  const oldStart = range.value.start;
  const oldScroll = scrollContainer.value?.scrollLeft || 0;
  const previousPeriod = period.value;
  const firstPage = pageNum.value === 0;
  loading.value = true;
  loadError.value = "";
  try {
    const page = await fetchProjectGanttPage(pageNum.value + 1, PAGE_SIZE);
    plans.value = [...plans.value, ...page.records];
    pageNum.value = page.pageNum;
    total.value = page.total;
    totalPage.value = page.totalPage;
    await nextTick();
    if (firstPage || previousPeriod !== period.value) locateToday();
    else if (scrollContainer.value) {
      // 新页可能带来更早的任务，补偿起点变化，使原来查看的日期仍留在原位置。
      scrollContainer.value.scrollLeft =
        oldScroll + getTimelinePosition(oldStart.diff(range.value.start, "day"), calendarColumns.value);
    }
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "计划加载失败，请重试";
  } finally {
    loading.value = false;
  }
};
onMounted(() => void loadMore());
</script>

<style scoped lang="scss">
@import "./index.scss";
</style>
