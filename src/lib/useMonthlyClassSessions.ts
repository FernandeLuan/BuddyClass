import { getMonthlyClassSessions } from "../features/classes/data";
import { useCachedQuery } from "./queryCache";
import type { CalendarSession } from "../components/ui/MonthCalendar";

export function useMonthlyClassSessions(month: Date) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const monthKey = year + "-" + String(monthIndex + 1).padStart(2, "0");

  return useCachedQuery<CalendarSession[]>(
    "calendar:month:" + monthKey,
    () => getMonthlyClassSessions(new Date(year, monthIndex, 1)),
    60_000,
  );
}
