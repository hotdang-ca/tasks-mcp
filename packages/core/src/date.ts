export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

export function formatCalendarDate(date: Date, timeZone?: string): string {
  const tz = timeZone ?? process.env.TASKS_TIMEZONE;
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz || undefined,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

export function getTodayDate(clock: Clock = systemClock, timeZone?: string): string {
  return formatCalendarDate(clock(), timeZone);
}

export function addDays(calendarDate: string, days: number): string {
  const [y, m, d] = calendarDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
