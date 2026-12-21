import { useMemo } from "react";
import { useLanguage } from "../../i18n/LanguageProvider";

export type CalendarSession = {
  id: string;
  class_id: string;
  starts_at: string;
  duration_minutes: number;
  meet_url: string | null;
  status: string;
  class_name: string;
};

type MonthCalendarProps = {
  month: Date;
  sessions: CalendarSession[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onMonthChange: (month: Date) => void;
  compact?: boolean;
  loading?: boolean;
  minMonth?: Date;
  maxMonth?: Date;
  onAddSession?: () => void;
};

export function localDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function MonthCalendar({
  month,
  sessions,
  selectedDate,
  onSelectDate,
  onMonthChange,
  compact = false,
  loading = false,
  minMonth,
  maxMonth,
  onAddSession,
}: MonthCalendarProps) {
  const { language, t } = useLanguage();
  const locale = language === "en" ? "en-US" : "pt-BR";
  const weekdays = language === "en" ? ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] : ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const monthOrdinal = year * 12 + monthIndex;
  const minMonthOrdinal = minMonth ? minMonth.getFullYear() * 12 + minMonth.getMonth() : Number.NEGATIVE_INFINITY;
  const maxMonthOrdinal = maxMonth ? maxMonth.getFullYear() * 12 + maxMonth.getMonth() : Number.POSITIVE_INFINITY;
  const canGoPrevious = monthOrdinal > minMonthOrdinal;
  const canGoNext = monthOrdinal < maxMonthOrdinal;
  const todayMonthOrdinal = new Date().getFullYear() * 12 + new Date().getMonth();
  const canGoToToday = todayMonthOrdinal >= minMonthOrdinal && todayMonthOrdinal <= maxMonthOrdinal;
  const monthTitle = new Date(year, monthIndex, 1).toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  });
  const todayKey = localDateKey(new Date());
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();

  const eventsByDate = useMemo(() => {
    const result = new Map<string, CalendarSession[]>();
    for (const session of sessions) {
      const key = localDateKey(new Date(session.starts_at));
      const entries = result.get(key) ?? [];
      entries.push(session);
      result.set(key, entries);
    }
    return result;
  }, [sessions]);

  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  function changeMonth(offset: number) {
    const nextMonth = new Date(year, monthIndex + offset, 1);
    const nextOrdinal = nextMonth.getFullYear() * 12 + nextMonth.getMonth();
    if (nextOrdinal < minMonthOrdinal || nextOrdinal > maxMonthOrdinal) return;
    onMonthChange(nextMonth);
  }

  function goToToday() {
    if (!canGoToToday) return;
    const today = new Date();
    onMonthChange(new Date(today.getFullYear(), today.getMonth(), 1));
    onSelectDate(localDateKey(today));
  }

  return (
    <section className={compact ? "month-calendar month-calendar--compact" : "month-calendar"} aria-label={t("Calendário mensal")} aria-busy={loading||undefined}>
      <header className="month-calendar__toolbar">
        <div className="month-calendar__month">
          <strong className="month-calendar__month-title">{monthTitle.charAt(0).toLocaleUpperCase(locale) + monthTitle.slice(1)}</strong>
          <small>{loading ? t("Carregando encontros...") : sessions.length + " " + t(sessions.length === 1 ? "encontro neste mês" : "encontros neste mês")}</small>
        </div>
        <div className="month-calendar__controls">
          {onAddSession ? (
            <button type="button" className="month-calendar__add" onClick={onAddSession} aria-label={t("Adicionar novo encontro")}>
              <i className="fa-solid fa-plus" aria-hidden="true" />
            </button>
          ) : null}
          <button type="button" onClick={() => changeMonth(-1)} aria-label={t("Mês anterior")} disabled={!canGoPrevious}>
            <i className="fa-solid fa-chevron-left" />
          </button>
          <button type="button" className="month-calendar__today" onClick={goToToday} disabled={!canGoToToday}>{t("Hoje")}</button>
          <button type="button" onClick={() => changeMonth(1)} aria-label={t("Próximo mês")} disabled={!canGoNext}>
            <i className="fa-solid fa-chevron-right" />
          </button>
        </div>
      </header>

      <div className="month-calendar__weekdays" aria-hidden="true">
        {weekdays.map((day) => <span key={day}>{day}</span>)}
      </div>

      <div className="month-calendar__grid">
        {cells.map((day, index) => {
          if (day === null) {
            return <span className="month-calendar__empty" key={"empty-" + index} aria-hidden="true" />;
          }
          if (loading) {
            return <span className="month-calendar__day-skeleton" key={"loading-" + day} aria-hidden="true"/>;
          }
          const key = localDateKey(new Date(year, monthIndex, day));
          const dayEvents = eventsByDate.get(key) ?? [];
          const isToday = key === todayKey;
          const isSelected = key === selectedDate;

          return (
            <button
              className={[
                "month-calendar__day",
                isToday ? "is-today" : "",
                isSelected ? "is-selected" : "",
                dayEvents.length ? "has-events" : "",
              ].filter(Boolean).join(" ")}
              key={key}
              type="button"
              onClick={() => onSelectDate(key)}
              aria-pressed={isSelected}
              aria-label={new Date(year, monthIndex, day).toLocaleDateString(locale, { dateStyle: "full" }) + (dayEvents.length ? ", " + dayEvents.length + " " + t(dayEvents.length === 1 ? "encontro" : "encontros") : ", " + t("sem encontros"))}
            >
              <span>{day}</span>
              {dayEvents.length ? (
                <span className="month-calendar__event-mark" aria-hidden="true">
                  {dayEvents.length > 1 ? dayEvents.length : ""}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="month-calendar__legend">
        <span><i className="month-calendar__legend-dot" /> {t("Dia com encontro")}</span>
        <span><i className="month-calendar__legend-today" /> {t("Hoje")}</span>
      </div>
    </section>
  );
}
