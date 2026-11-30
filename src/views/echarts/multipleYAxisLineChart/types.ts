export interface AlarmDataItem {
  paramCode: string;
  paramName: string;
  paramUnit: string;
  dataList: {
    timeStr: string;
    value: number;
  }[];
}
