import { historyAlarmMockData, type HistoryAlarmRecord } from "@/api/modules/historyAlarm";

type PivotCellValue = string | number;

interface PivotField {
  label: string;
  width: number;
  getValue: (record: HistoryAlarmRecord) => PivotCellValue;
}

const pivotFields: PivotField[] = [
  { label: "监控参数编码", width: 150, getValue: record => record.monitorParamCode },
  { label: "所属业务", width: 120, getValue: record => record.businessType },
  { label: "告警状态", width: 130, getValue: record => record.alarmStatus },
  { label: "消报方式", width: 120, getValue: record => record.clearMethod },
  { label: "是否屏蔽", width: 90, getValue: record => record.shielded },
  { label: "关联系统", width: 110, getValue: record => record.systemCode },
  { label: "关联方案编号", width: 150, getValue: record => record.relatedPlanCode },
  { label: "监控类型", width: 180, getValue: record => record.monitorType },
  { label: "开始时间", width: 170, getValue: record => record.startTime },
  { label: "结束时间", width: 170, getValue: record => record.endTime }
];

const sourceFields: PivotField[] = [...pivotFields, { label: "序号", width: 80, getValue: record => record.id }];
const sourceSheetIndex = "historyAlarmPivotData";
const pivotSheetIndex = "historyAlarmPivot";
const sourceLastRow = historyAlarmMockData.length;
const sourceLastColumn = sourceFields.length - 1;

const getCellType = (value: PivotCellValue) => (typeof value === "number" ? "n" : "g");

const createCell = (row: number, column: number, value: PivotCellValue, header = false) => ({
  r: row,
  c: column,
  v: {
    v: value,
    m: String(value),
    ct: {
      fa: "General",
      t: getCellType(value)
    },
    ...(header
      ? {
          bl: 1,
          bg: "#EAF2FF",
          fc: "#1F2937",
          ht: 0,
          vt: 0
        }
      : {})
  }
});

const sourceCellData = sourceFields.map((field, column) => createCell(0, column, field.label, true));

historyAlarmMockData.forEach((record, recordIndex) => {
  sourceFields.forEach((field, column) => {
    sourceCellData.push(createCell(recordIndex + 1, column, field.getValue(record)));
  });
});

const columnLength = sourceFields.reduce<Record<string, number>>((result, field, index) => {
  result[String(index)] = field.width;
  return result;
}, {});

export const sheetPivotTableData = {
  name: "PivotTableData",
  color: "",
  index: sourceSheetIndex,
  order: "0",
  status: 0,
  hide: 0,
  row: Math.max(sourceLastRow + 20, 120),
  column: Math.max(sourceFields.length + 3, 14),
  config: {
    merge: {},
    rowlen: {
      "0": 32
    },
    columnlen: columnLength
  },
  celldata: sourceCellData,
  chart: [],
  ch_width: sourceFields.reduce((total, field) => total + field.width, 0),
  rh_height: Math.max(sourceLastRow + 20, 120) * 19,
  luckysheet_select_save: [
    {
      row: [0, 0],
      column: [0, 0]
    }
  ],
  luckysheet_selection_range: [],
  scrollLeft: 0,
  scrollTop: 0
};

export const sheetPivotTable = {
  name: "报警数据透视表",
  color: "",
  index: pivotSheetIndex,
  order: "1",
  status: 1,
  hide: 0,
  row: 80,
  column: 30,
  config: {},
  celldata: [],
  chart: [],
  ch_width: 2400,
  rh_height: 1800,
  luckysheet_select_save: [
    {
      row: [0, 0],
      column: [0, 0]
    }
  ],
  luckysheet_selection_range: [],
  scrollLeft: 0,
  scrollTop: 0,
  isPivotTable: true,
  pivotTable: {
    pivot_select_save: {
      left: 0,
      width: sourceFields.reduce((total, field) => total + field.width, 0),
      top: 0,
      height: (sourceLastRow + 1) * 19,
      left_move: 0,
      width_move: sourceFields.reduce((total, field) => total + field.width, 0),
      top_move: 0,
      height_move: (sourceLastRow + 1) * 19,
      row: [0, sourceLastRow],
      column: [0, sourceLastColumn],
      row_focus: 0,
      column_focus: 0
    },
    pivotDataSheetIndex: sourceSheetIndex,
    column: [
      {
        index: 7,
        name: "监控类型",
        fullname: "监控类型",
        order: "asc",
        orderby: "self",
        stastic: "true"
      }
    ],
    row: [
      {
        index: 1,
        name: "所属业务",
        fullname: "所属业务",
        order: "asc",
        orderby: "self",
        stastic: "true"
      }
    ],
    filter: [],
    values: [
      {
        index: 10,
        name: "序号",
        fullname: "序号",
        sumtype: "SUM",
        nameindex: 0
      }
    ],
    showType: "column",
    drawPivotTable: true,
    pivotTableBoundary: [0, 0]
  }
};

export const getLuckysheetPivotTableData = () => JSON.parse(JSON.stringify([sheetPivotTableData, sheetPivotTable]));
