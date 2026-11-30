import FcDesigner, { type DragRule } from "@form-create/antd-designer";
import BusinessCurve from "./BusinessCurve.vue";
import BusinessTable from "./BusinessTable.vue";
import TableGridSettings from "./TableGridSettings.vue";
import { createBusinessId, createDefaultGrid, DEFAULT_ROW_HEIGHT } from "./model";

export const businessMenu = { name: "business", title: "业务组件", before: true };

const tableType = "businessTable";
const curveType = "businessCurve";
const tableSettingsType = "businessTableGridSettings";

FcDesigner.component(tableType, BusinessTable);
FcDesigner.component(curveType, BusinessCurve);
FcDesigner.designerForm.component(tableSettingsType, TableGridSettings);

export const businessRules: DragRule[] = [
  {
    name: tableType,
    label: "二维表格",
    menu: businessMenu.name,
    icon: "icon-table",
    input: true,
    languageKey: [],
    rule: () => ({
      type: tableType,
      field: createBusinessId(),
      title: "",
      value: {},
      props: { tableName: "二维表格", headerName: "项目", rowHeight: DEFAULT_ROW_HEIGHT, grid: createDefaultGrid() }
    }),
    props: () => [
      { type: "input", field: "tableName", title: "表格名称" },
      { type: "input", field: "headerName", title: "表头名称" },
      { type: "inputNumber", field: "rowHeight", title: "行高（px）", props: { min: 30, precision: 0, addonAfter: "px" } },
      { type: tableSettingsType, field: "grid" }
    ]
  },
  {
    name: curveType,
    label: "uplot曲线图",
    menu: businessMenu.name,
    icon: "icon-rate",
    mask: false,
    languageKey: [],
    rule: () => ({ type: curveType, col: { show: true, span: 24 } }),
    props: () => []
  }
];
