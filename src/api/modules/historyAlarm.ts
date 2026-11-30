import dayjs from "dayjs";
import { ReqPage, ResPage } from "@/api/interface";

export const businessTypes = ["稳态报警", "变工况报警", "关联参数报警", "事故工况报警"] as const;
export const alarmStatuses = ["报警中已确认", "已消报待确认", "消报已确认", "报警中未确认"] as const;
export const clearMethods = ["方案停止消报", "手动消报"] as const;
export const monitorTypes = [
  "稳态高报",
  "稳态低报",
  "稳态高高报",
  "稳态低低报",
  "变工况监控参数报警",
  "关联参数高报",
  "关联参数低报",
  "进入事故工况报警"
] as const;

export type BusinessType = (typeof businessTypes)[number];
export type AlarmStatus = (typeof alarmStatuses)[number];
export type ClearMethod = (typeof clearMethods)[number];
export type MonitorType = (typeof monitorTypes)[number];
export type ShieldStatus = "是" | "否";

export interface HistoryAlarmRecord {
  id: number;
  monitorParamCode: string;
  businessType: BusinessType;
  alarmStatus: AlarmStatus;
  clearMethod: ClearMethod;
  shielded: ShieldStatus;
  systemCode: string;
  relatedPlanCode: string;
  monitorType: MonitorType;
  startTime: string;
  endTime: string;
}

export interface HistoryAlarmListParams extends ReqPage {
  monitorParamCode?: string;
  businessType?: BusinessType;
  alarmStatus?: AlarmStatus;
  monitorType?: MonitorType;
}

type HistoryAlarmListResponse = {
  code: number;
  data: ResPage<HistoryAlarmRecord>;
  msg: string;
};

const systemCodes = ["DCS01", "SIS02", "APC03", "MES04", "EMS05"];
const businessCodePrefixes: Record<BusinessType, string> = {
  稳态报警: "ST",
  变工况报警: "VC",
  关联参数报警: "RP",
  事故工况报警: "AC"
};
const monitorTypesByBusiness: Record<BusinessType, readonly MonitorType[]> = {
  稳态报警: ["稳态高报", "稳态低报", "稳态高高报", "稳态低低报"],
  变工况报警: ["变工况监控参数报警"],
  关联参数报警: ["关联参数高报", "关联参数低报"],
  事故工况报警: ["进入事故工况报警"]
};

export const historyAlarmMockData: HistoryAlarmRecord[] = Array.from({ length: 100 }, (_, index) => {
  const id = index + 1;
  const businessType = businessTypes[index % businessTypes.length];
  const businessMonitorTypes = monitorTypesByBusiness[businessType];
  const monitorType = businessMonitorTypes[Math.floor(index / businessTypes.length) % businessMonitorTypes.length];
  const startTime = dayjs("2026-08-01 12:00:00").subtract(index * 75, "minute");
  return {
    id,
    monitorParamCode: `${businessCodePrefixes[businessType]}-PARAM-${String(id).padStart(4, "0")}`,
    businessType,
    alarmStatus: alarmStatuses[Math.floor(index / businessTypes.length) % alarmStatuses.length],
    clearMethod: clearMethods[Math.floor(index / 2) % clearMethods.length],
    shielded: index % 5 === 0 ? "是" : "否",
    systemCode: systemCodes[index % systemCodes.length],
    relatedPlanCode: `ALM-PLAN-${String((index % 32) + 1).padStart(3, "0")}`,
    monitorType,
    startTime: startTime.format("YYYY-MM-DD HH:mm:ss"),
    endTime: startTime.add(18 + (index % 8) * 11, "minute").format("YYYY-MM-DD HH:mm:ss")
  };
});

export const getHistoryAlarmList = (params: HistoryAlarmListParams): Promise<HistoryAlarmListResponse> => {
  const { pageNum, pageSize, monitorParamCode = "", businessType, alarmStatus, monitorType } = params;
  const paramCodeKeyword = monitorParamCode.trim().toUpperCase();
  const filteredList = historyAlarmMockData.filter(item => {
    const matchParamCode = paramCodeKeyword ? item.monitorParamCode.includes(paramCodeKeyword) : true;
    const matchBusinessType = businessType ? item.businessType === businessType : true;
    const matchAlarmStatus = alarmStatus ? item.alarmStatus === alarmStatus : true;
    const matchMonitorType = monitorType ? item.monitorType === monitorType : true;
    return matchParamCode && matchBusinessType && matchAlarmStatus && matchMonitorType;
  });
  const start = (pageNum - 1) * pageSize;

  return Promise.resolve({
    code: 200,
    data: {
      list: filteredList.slice(start, start + pageSize),
      pageNum,
      pageSize,
      total: filteredList.length
    },
    msg: "成功"
  });
};
