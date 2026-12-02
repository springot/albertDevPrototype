import dayjs from "dayjs";
import uPlot from "uplot";
import { queryCurve } from "@/views/form/customForm/api";
import { curveStroke, getCurveChartData, getCurveChartOptions } from "@/views/form/customForm/curveChart";
import {
  CURVE_FREQUENCIES,
  CURVE_TIME_FORMAT,
  type CurveQueries,
  type CurveQuery,
  type CurveResult
} from "@/views/form/customForm/model";

export interface ReportCurveImage {
  src: string;
  alt: string;
}

async function renderCurveImage(result: CurveResult, query: CurveQuery, isSample: boolean): Promise<ReportCurveImage> {
  const width = 760;
  const height = 300;
  const headerHeight = 62;
  const legendHeight = 28;
  const title = isSample ? "uPlot 曲线图（示例数据）" : "uPlot 曲线图";
  const names = result.series.map(series => series.name);
  let chart: uPlot | undefined;
  try {
    const source = await new Promise<HTMLCanvasElement>(resolve => {
      chart = new uPlot(
        {
          ...getCurveChartOptions(result),
          title: undefined,
          width,
          height,
          legend: { show: false },
          cursor: { show: false },
          select: { show: false },
          hooks: { ready: [plot => resolve(plot.ctx.canvas)] }
        },
        getCurveChartData(result),
        document.createElement("div")
      );
    });
    const scale = source.width / width;
    const image = document.createElement("canvas");
    image.width = source.width;
    image.height = Math.round((headerHeight + height + legendHeight) * scale);
    const context = image.getContext("2d");
    const alt = `${title} · ${names.join("、")}`;
    if (!context) return { src: source.toDataURL("image/png"), alt };

    const frequency = CURVE_FREQUENCIES.find(item => item.value === query.frequency)?.label;
    const period = `${dayjs.unix(query.start).format(CURVE_TIME_FORMAT)} 至 ${dayjs.unix(query.end).format(CURVE_TIME_FORMAT)}`;
    context.scale(scale, scale);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, headerHeight + height + legendHeight);
    context.drawImage(source, 0, headerHeight, width, height);
    context.fillStyle = "#1f2937";
    context.font = "600 18px sans-serif";
    context.fillText(title, 16, 25);
    context.fillStyle = "#475569";
    context.font = "13px sans-serif";
    context.fillText(frequency ? `${period} · ${frequency}` : period, 16, 48, width - 32);
    let x = 16;
    for (const [index, name] of names.entries()) {
      context.fillStyle = curveStroke(index);
      context.fillRect(x, headerHeight + height + 11, 16, 3);
      context.fillStyle = "#1f2937";
      context.fillText(name, x + 22, headerHeight + height + 17);
      x += context.measureText(name).width + 42;
    }
    return { src: image.toDataURL("image/png"), alt };
  } finally {
    chart?.destroy();
  }
}

export async function captureReportCurves(root: HTMLElement, queries: CurveQueries = {}) {
  const now = dayjs();
  const sample = { name: "机组功率", start: now.subtract(1, "day").unix(), end: now.unix(), frequency: 3600 };
  const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-report-uplot]"));
  const images = await Promise.all(
    nodes.map(async node => {
      const saved = queries[node.dataset.reportUplot ?? ""];
      const query = saved ?? sample;
      const result = await queryCurve(query);
      const image = result.series.length ? await renderCurveImage(result, query, !saved) : null;
      return [node, image] as const;
    })
  );
  return new Map(images);
}
