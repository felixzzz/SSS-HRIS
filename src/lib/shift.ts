import {
  getJakartaDateString,
  getJakartaMinutesOfDay,
  parseTimeToMinutes,
} from './geofence';

const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

export function isOvernightShift(startTime: string, endTime: string): boolean {
  return parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime);
}

/**
 * Returns ISO weekday in Asia/Jakarta: 1 (Monday) .. 7 (Sunday).
 */
export function getJakartaDayOfWeek(date: Date = new Date()): number {
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MS);
  const utcDay = shifted.getUTCDay(); // 0=Sun..6=Sat
  return utcDay === 0 ? 7 : utcDay;
}

export function isWorkDay(workDays: string, date: Date): boolean {
  const day = String(getJakartaDayOfWeek(date));
  return workDays.split(',').map((d) => d.trim()).includes(day);
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays (positive or negative).
 */
export function shiftJakartaDateString(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export interface SimpleSchedule {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  gracePeriodMinutes: number;
  color: string;
}

/**
 * Determines whether a check-in at `now` belongs to yesterday's overnight shift
 * (if yesterday had an overnight schedule and `now` is before its `endTime`).
 */
export function shouldUseYesterdayOvernightShift(
  now: Date,
  yesterdaySchedule: SimpleSchedule | null,
  hasYesterdayLog: boolean
): boolean {
  if (!yesterdaySchedule || hasYesterdayLog) return false;
  const overnight =
    yesterdaySchedule.isOvernight ||
    isOvernightShift(yesterdaySchedule.startTime, yesterdaySchedule.endTime);
  if (!overnight) return false;

  const nowMinutes = getJakartaMinutesOfDay(now);
  const endMinutes = parseTimeToMinutes(yesterdaySchedule.endTime);
  return nowMinutes < endMinutes;
}

export function getJakartaDateRangeStrings(startDateStr: string, endDateStr: string): string[] {
  const result: string[] = [];
  let cursor = startDateStr;
  let guard = 0;
  while (cursor <= endDateStr && guard < 62) {
    result.push(cursor);
    cursor = shiftJakartaDateString(cursor, 1);
    guard++;
  }
  return result;
}

export function getTodayJakartaDateString(now: Date = new Date()): string {
  return getJakartaDateString(now);
}
