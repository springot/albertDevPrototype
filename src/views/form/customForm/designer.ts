import FcDesigner, { type DragRule } from "@form-create/antd-designer";
import Antd from "ant-design-vue";
import { getCurrentInstance, type App } from "vue";
import BusinessCurve from "./BusinessCurve.vue";
import BusinessTable from "./BusinessTable.vue";
import TableGridSettings from "./TableGridSettings.vue";
import { createBusinessId, createDefaultGrid, DEFAULT_ROW_HEIGHT } from "./model";
import { reindexTableValue } from "./tableValue";

export const businessMenu = { name: "business", title: "业务组件", before: true };

const tableType = "businessTable";
const curveType = "businessCurve";
const tableSettingsType = "businessTableGridSettings";

// 业务组件既用于设计预览，也用于填写和报告快照。网格设置控件只用于设计器属性面板。
FcDesigner.component(tableType, BusinessTable);
FcDesigner.component(curveType, BusinessCurve);
FcDesigner.designerForm.component(tableSettingsType, TableGridSettings);

const installedApps = new WeakSet<App>();

// 三个页面共用设计器的 FormCreate 运行时，并在每个 Vue 应用里安装一次 Ant Design Vue。
export function useBusinessFormRenderer() {
  const app = getCurrentInstance()?.appContext.app;
  if (app && !installedApps.has(app)) {
    app.use(Antd);
    installedApps.add(app);
  }
  return FcDesigner.formCreate;
}

// rule 生成拖入画布后的字段配置，props 定义右侧可以编辑的组件属性。
export const createBusinessRules = (): DragRule[] => [
  {
    name: tableType,
    label: "二维表格",
    menu: businessMenu.name,
    icon: "icon-table",
    input: true,
    languageKey: [],
    rule: () => {
      const grid = createDefaultGrid();
      return {
        type: tableType,
        field: createBusinessId(),
        title: "",
        value: reindexTableValue(undefined, grid, grid),
        props: { tableName: "二维表格", headerName: "项目", rowHeight: DEFAULT_ROW_HEIGHT, grid }
      };
    },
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
