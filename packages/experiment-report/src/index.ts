import type { RouteRecordRaw } from "vue-router";
import ExperimentFormDesigner from "./ExperimentFormDesigner.vue";
import ExperimentFormRecords from "./ExperimentFormRecords.vue";
import ExperimentReportDesigner from "./ExperimentReportDesigner.vue";
import "./panel.css";

export { ExperimentFormDesigner, ExperimentFormRecords, ExperimentReportDesigner };
export { renderFlyingSaucerDocument, renderReportDocument } from "./report/experimentPrintDocument.js";
export { renderRecordBody } from "./report/experimentReportEditor.js";
export {
  createBrowserExperimentReportDataSource,
  createExperimentReport,
  createHttpExperimentReportDataSource
} from "./runtime.js";
export type {
  ApprovalNodeEntry,
  ApprovalNodeItem,
  ExperimentReportDataSource,
  ExperimentReportDraft,
  ExperimentCurveQuery,
  ExperimentCurveValue,
  ExperimentParameterValue,
  ExperimentUnitQuery,
  FormConfiguration,
  FormDefinition,
  FormRecordInput,
  FormRecordSummary,
  RecordApprovalData,
  ReportApprovalItem,
  SavedFormRecord
} from "./runtime.js";

export interface ExperimentReportRouteOptions {
  basePath?: string;
  namePrefix?: string;
}

export function createExperimentReportRoutes({
  basePath = "/experiment-report",
  namePrefix = "experimentReport"
}: ExperimentReportRouteOptions = {}): RouteRecordRaw[] {
  const base = basePath.replace(/\/+$/, "");
  const recordsName = `${namePrefix}Records`;
  const formName = `${namePrefix}Form`;
  const configName = `${namePrefix}Config`;

  return [
    { path: base || "/", redirect: { name: recordsName } },
    {
      path: `${base}/records`,
      name: recordsName,
      component: ExperimentFormRecords,
      props: { formRoute: { name: formName }, reportRoute: { name: configName } },
      meta: { title: "表单记录列表" }
    },
    { path: `${base}/form`, name: formName, component: ExperimentFormDesigner, meta: { title: "自定义表单配置" } },
    { path: `${base}/config`, name: configName, component: ExperimentReportDesigner, meta: { title: "报告配置" } }
  ];
}
