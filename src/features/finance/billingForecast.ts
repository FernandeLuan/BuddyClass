export type BillingScheduleFrequency = "weekly" | "biweekly" | "monthly" | "custom";

export type BillingScheduleForecast = {
  amount: number;
  currency: string;
  frequency: BillingScheduleFrequency;
  custom_interval_days: number | null;
  next_due_date: string;
  billing_day: number;
};

/** Returns expected due dates without creating financial charge records. */
export function getUpcomingBillingDates(schedule: BillingScheduleForecast, count = 12): string[] {
  const dates: string[] = [];
  let current = schedule.next_due_date;
  const formatDateKey = (date: Date) => [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");

  for (let index = 0; index < Math.max(0, Math.floor(count)); index += 1) {
    dates.push(current);
    const [year, month, day] = current.split("-").map(Number);

    if (schedule.frequency === "weekly" || schedule.frequency === "biweekly" || schedule.frequency === "custom") {
      const interval = schedule.frequency === "weekly"
        ? 7
        : schedule.frequency === "biweekly"
          ? 14
          : schedule.custom_interval_days ?? 0;
      if (interval < 1 || interval > 365) break;
      current = formatDateKey(new Date(Date.UTC(year, month - 1, day + interval)));
      continue;
    }

    const nextMonth = new Date(Date.UTC(year, month, 1));
    const targetYear = nextMonth.getUTCFullYear();
    const targetMonth = nextMonth.getUTCMonth();
    const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const billingDay = Math.min(Math.max(1, schedule.billing_day || day), lastDay);
    current = [
      targetYear,
      String(targetMonth + 1).padStart(2, "0"),
      String(billingDay).padStart(2, "0"),
    ].join("-");
  }

  return dates;
}
