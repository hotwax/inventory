import { commonUtil } from "@common";
import { DateTime } from "luxon";

export function getCurrentTime(zone: string, format = "t ZZZZ"): string {
  if(!zone) {return "";}

  return DateTime.now().setZone(zone).toFormat(format);
}

export function formatTransferDateTime(value: unknown) {
  return commonUtil.formatDateTimeValue(value) || "-";
}
