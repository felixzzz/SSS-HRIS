/**
 * Counts working days between two YYYY-MM-DD dates (inclusive), skipping
 * non-working weekdays (workDays: "1,2,3,4,5", 1=Mon..7=Sun) and holidays.
 */
export function countLeaveDays(
  startDate: string,
  endDate: string,
  workDays: string,
  holidays: Set<string> = new Set()
): number {
  const working = new Set(workDays.split(',').map(Number));
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (end < start) return 0;

  let count = 0;
  for (
    let d = new Date(start);
    d <= end;
    d = new Date(d.getTime() + 24 * 60 * 60 * 1000)
  ) {
    const iso = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
    const key = d.toISOString().slice(0, 10);
    if (working.has(iso) && !holidays.has(key)) count++;
  }
  return count;
}

export function isDateInRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}
