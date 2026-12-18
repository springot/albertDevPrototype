import { inject, type App, type InjectionKey } from "vue";
import type { ExperimentReportDataSource } from "./experimentReportApi.js";
import { createBrowserExperimentReportDataSource } from "./experimentReportBrowserData.js";

export { createHttpExperimentReportDataSource } from "./experimentReportApi.js";
export { createBrowserExperimentReportDataSource } from "./experimentReportBrowserData.js";
export type {
  ApprovalNodeEntry,
  ApprovalNodeItem,
  ExperimentReportDataSource,
  ExperimentReportDraft,
  RecordApprovalData,
  ReportApprovalItem
} from "./experimentReportApi.js";
export type {
  ExperimentCurveQuery,
  ExperimentCurveValue,
  ExperimentParameterValue,
  ExperimentUnitQuery,
  FormConfiguration,
  FormDefinition,
  FormRecordInput,
  FormRecordSummary,
  SavedFormRecord
} from "./form/experimentFormModel.js";

const dataSourceKey: InjectionKey<ExperimentReportDataSource> = Symbol("experimentReportDataSource");
const defaultDataSource = createBrowserExperimentReportDataSource();

export function createExperimentReport({ dataSource = defaultDataSource }: { dataSource?: ExperimentReportDataSource } = {}) {
  return {
    install(app: App) {
      app.provide(dataSourceKey, dataSource);
    }
  };
}

export function useExperimentReportDataSource() {
  return inject(dataSourceKey, defaultDataSource);
}
