import dayjs from "dayjs";
import type uPlot from "uplot";
import type { InjectionKey, Ref } from "vue";
import { CURVE_TIME_FORMAT, type CurveQueries, type CurveResult } from "./model";

export const curveQueriesKey: InjectionKey<Ref<CurveQueries>> = Symbol("curveQueries");

export const curveStroke = (index: number) => (index % 2 === 0 ? "#1677ff" : "#13a075");

// uPlot 要求第一组是共用的横轴时间，后续各组按曲线顺序提供纵轴数据。
export function getCurveChartData(result: CurveResult): uPlot.AlignedData {
  return [result.timestamps, ...result.series.map(series => series.values)];
}

// 填写时的交互曲线和报告中的静态曲线共用坐标轴格式、配色和系列设置。
export function getCurveChartOptions(result: CurveResult | undefined): Omit<uPlot.Options, "width" | "height" | "hooks"> {
  return {
    title: "uplot曲线图",
    legend: { live: false },
    scales: { x: { time: true } },
    axes: [
      {
        space: 96,
        values: (_self, ticks, _axisIndex, _space, increment) => {
          const format = increment >= 86400 ? "MM-DD" : increment >= 60 ? "MM-DD HH:mm" : "HH:mm:ss";
          return ticks.map(tick => dayjs.unix(tick).format(format));
        }
      },
      {}
    ],
    series: [
      { value: (_self, value) => (value == null ? "" : dayjs.unix(value).format(CURVE_TIME_FORMAT)) },
      ...(result?.series ?? []).map((series, index) => ({
        label: series.name,
        stroke: curveStroke(index),
        width: 2,
        ...(result?.timestamps.length === 1 && { points: { show: true } })
      }))
    ]
  };
}
