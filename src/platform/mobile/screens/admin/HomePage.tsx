import { useState } from "react";
import type { AdminPage } from "../../../../app/types";
import { MonthCalendar, localDateKey } from "../../../../components/ui/MonthCalendar";
import { useMonthlyClassSessions } from "../../../../lib/useMonthlyClassSessions";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useCachedQuery } from "../../../../lib/queryCache";

type DashboardData = {
  lessonsToday: number;
  pendingCorrections: number;
  activeStudents: number;
};

type HomePageProps = {
  onNavigate: (page: AdminPage) => void;
};

const initialDashboard: DashboardData = {
  lessonsToday: 0,
  pendingCorrections: 0,
  activeStudents: 0,
};

function firstOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function HomePage({ onNavigate }: HomePageProps) {
  const currentDate = new Date();
  const dayKey = localDateKey(currentDate);
  const [calendarMonth, setCalendarMonth] = useState(() => firstOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(dayKey);

  const { data, isLoading: loading, error: queryError } = useCachedQuery<DashboardData>(
    "home:dashboard:" + dayKey,
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");

      const todayStart = new Date(currentDate);
      todayStart.setHours(0, 0, 0, 0);
      const tomorrowStart = new Date(todayStart);
      tomorrowStart.setDate(tomorrowStart.getDate() + 1);

      const [todayResult, studentsResult, pendingCorrectionsResult] = await Promise.all([
        supabase.from("class_sessions").select("id", { count: "exact", head: true })
          .gte("starts_at", todayStart.toISOString())
          .lt("starts_at", tomorrowStart.toISOString())
          .neq("status", "canceled"),
        supabase.from("student_profiles").select("profile_id", { count: "exact", head: true })
          .eq("account_status", "active"),
        supabase.from("student_responses")
          .select("id,evaluation_attempts!left(id)", { count: "exact", head: true })
          .is("evaluation_attempts.id", null),
      ]);

      for (const result of [todayResult, studentsResult, pendingCorrectionsResult]) {
        if (result.error) throw result.error;
      }

      return {
        lessonsToday: todayResult.count ?? 0,
        pendingCorrections: pendingCorrectionsResult.count ?? 0,
        activeStudents: studentsResult.count ?? 0,
      };
    },
    60_000,
  );

  const { data: calendarSessions = [], isLoading: calendarLoading, error: calendarError } =
    useMonthlyClassSessions(calendarMonth);
  const dashboard = data ?? initialDashboard;
  const error = queryError
    ? describeSupabaseError("Carregamento do painel", queryError)
    : calendarError
      ? describeSupabaseError("Carregamento do calendário", calendarError)
      : "";
  const selectedSessions = calendarSessions.filter((session) =>
    localDateKey(new Date(session.starts_at)) === selectedDate,
  );
  const selectedDateLabel = new Date(selectedDate + "T12:00:00").toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  function changeCalendarMonth(nextMonth: Date) {
    const first = firstOfMonth(nextMonth);
    setCalendarMonth(first);
    setSelectedDate(localDateKey(first));
  }

  return (
    <div className="page-stack">
      <section className="dashboard-metrics" aria-label="Resumo do dia" aria-busy={loading || undefined}>
        <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir agenda de aulas de hoje" onClick={() => onNavigate("Agenda")}>
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--blue" aria-hidden="true"><i className="fa-solid fa-calendar-check" /></span>
            <strong>{loading ? "—" : dashboard.lessonsToday}</strong>
          </span>
          <span>Aulas de hoje</span>
        </button>
        <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir atividades pendentes de correção" onClick={() => onNavigate("Atividades")}>
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--violet" aria-hidden="true"><i className="fa-solid fa-pen-to-square" /></span>
            <strong>{loading ? "—" : dashboard.pendingCorrections}</strong>
          </span>
          <span>Para corrigir</span>
        </button>
        <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir gestão de alunos ativos" onClick={() => onNavigate("Alunos")}>
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--green" aria-hidden="true"><i className="fa-solid fa-user-group" /></span>
            <strong>{loading ? "—" : dashboard.activeStudents}</strong>
          </span>
          <span>Alunos ativos</span>
        </button>
      </section>

      {error ? <p className="dashboard-error" role="alert">{error}</p> : null}

      <section className="dashboard-section">
        <div className="section-heading">
          <div><span className="section-heading__eyebrow">ACOMPANHAMENTO</span><h2>Visão do mês</h2></div>
          <button type="button" onClick={() => onNavigate("Agenda")}>Abrir agenda <i className="fa-solid fa-arrow-right" /></button>
        </div>
        <div className="dashboard-card dashboard-card--calendar">
          <MonthCalendar
            compact
            month={calendarMonth}
            sessions={calendarSessions}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onMonthChange={changeCalendarMonth}
            loading={calendarLoading}
          />
          <div className="home-calendar__day">
            <div className="home-calendar__day-heading">
              <strong>{selectedDateLabel.charAt(0).toLocaleUpperCase("pt-BR") + selectedDateLabel.slice(1)}</strong>
              <span>{selectedSessions.length} encontro(s)</span>
            </div>
            {selectedSessions.length ? (
              <div className="home-calendar__events">
                {selectedSessions.slice(0, 3).map((session) => (
                  <div className="home-calendar__event" key={session.id}>
                    <span className="home-calendar__event-time">{new Date(session.starts_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                    <span className="home-calendar__event-name">{session.class_name}</span>
                    {session.meet_url ? <a href={session.meet_url} target="_blank" rel="noreferrer" aria-label={"Abrir Meet de " + session.class_name}><i className="fa-solid fa-video" /></a> : null}
                  </div>
                ))}
                {selectedSessions.length > 3 ? <small>+ {selectedSessions.length - 3} encontro(s) neste dia</small> : null}
              </div>
            ) : (
              <p className="home-calendar__empty">Nenhum encontro neste dia.</p>
            )}
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading"><div><span className="section-heading__eyebrow">ATALHOS</span><h2>Organize seu espaço</h2></div></div>
        <div className="quick-actions">
          <button type="button" onClick={() => onNavigate("Turmas")}><i className="fa-solid fa-chalkboard-user" /><span>Nova turma</span></button>
          <button type="button" onClick={() => onNavigate("Agenda")}><i className="fa-solid fa-calendar-plus" /><span>Agendar aula</span></button>
          <button type="button" onClick={() => onNavigate("Alunos")}><i className="fa-solid fa-user-plus" /><span>Ver alunos</span></button>
          <button type="button" onClick={() => onNavigate("Atividades")}><i className="fa-solid fa-list-check" /><span>Nova atividade</span></button>
        </div>
      </section>
    </div>
  );
}
