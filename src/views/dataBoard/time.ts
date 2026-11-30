import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import customParseFormat from "dayjs/plugin/customParseFormat";

dayjs.extend(utc);
dayjs.extend(customParseFormat);

export const DATE_FORMAT = "YYYY-MM-DD";
const BUSINESS_OFFSET = 8 * 60;

/** 用 UTC 进行纯日期校验和日历运算，避免浏览器时区改变日期。 */
export function parseBusinessDate(value: string) {
  const date = dayjs.utc(value, DATE_FORMAT, true);
  return date.isValid() ? date : undefined;
}

export function defaultDateRange(): [string, string] {
  const now = dayjs.utc().add(BUSINESS_OFFSET, "minute");
  return [now.startOf("month").format(DATE_FORMAT), now.endOf("month").format(DATE_FORMAT)];
}
