import { useState, type FormEvent } from "react";
import type { AdminPage } from "../../../../app/types";
import { MonthCalendar, localDateKey, type CalendarSession } from "../../../../components/ui/MonthCalendar";
import { useMonthlyClassSessions } from "../../../../lib/useMonthlyClassSessions";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { BuddyMascot } from "../../../../components/mascot/BuddyMascot";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { Modal } from "../../../../components/ui/Modal";
import { EmptyState } from "../../../../components/ui/EmptyState";

type DashboardData = {
  lessonsToday: number;
  pendingCorrections: number;
  activeStudents: number;
};
type ClassOption = { id: string; name: string; meet_url: string | null };
type HomePageProps = { displayName: string; onNavigate: (page: AdminPage) => void };

const initialDashboard: DashboardData = { lessonsToday: 0, pendingCorrections: 0, activeStudents: 0 };

function firstOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function dateForInput(value: string) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function HomePage({ displayName, onNavigate }: HomePageProps) {
  const currentDate = new Date();
  const dayKey = localDateKey(currentDate);
  const [calendarMonth, setCalendarMonth] = useState(() => firstOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(dayKey);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<CalendarSession | null>(null);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [sessionClassId, setSessionClassId] = useState("");
  const [sessionDate, setSessionDate] = useState(dayKey);
  const [sessionTime, setSessionTime] = useState("");
  const [duration, setDuration] = useState("60");
  const [meetUrl, setMeetUrl] = useState("");
  const [weekly, setWeekly] = useState(false);
  const [endsOn, setEndsOn] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [saving, setSaving] = useState(false);
  const { confirm, notify } = useFeedback();

  const {
    data: dashboardData,
    isLoading: dashboardLoading,
    error: dashboardError,
    refetch: refetchDashboard,
  } = useCachedQuery<DashboardData>(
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
        supabase.from("student_profiles")
          .select("profile_id,profile:profiles!student_profiles_profile_id_fkey!inner(role)", { count: "exact", head: true })
          .eq("account_status", "active")
          .eq("profile.role", "student"),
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

  const { data: calendarSessions = [], isLoading: calendarLoading, error: calendarError, refetch: refetchMonth } =
    useMonthlyClassSessions(calendarMonth);
  const { data: classes = [], isLoading: classesLoading, error: classesError } = useCachedQuery<ClassOption[]>(
    "classes:select-options",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const { data, error } = await supabase.from("classes").select("id,name,meet_url").order("name");
      if (error) throw error;
      return (data ?? []) as ClassOption[];
    },
    60_000,
  );

  const dashboard = dashboardData ?? initialDashboard;
  const error = dashboardError
    ? describeSupabaseError("Carregamento do painel", dashboardError)
    : calendarError
      ? describeSupabaseError("Carregamento do calendário", calendarError)
      : classesError
        ? describeSupabaseError("Carregamento das turmas", classesError)
        : "";
  const selectedSessions = calendarSessions.filter((session) =>
    localDateKey(new Date(session.starts_at)) === selectedDate,
  );
  const selectedDateLabel = new Date(selectedDate + "T12:00:00").toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const firstName = displayName.trim().split(/\s+/)[0] || "Professor";

  function changeCalendarMonth(nextMonth: Date) {
    const first = firstOfMonth(nextMonth);
    setCalendarMonth(first);
    setSelectedDate(localDateKey(first));
  }

  function scrollToCalendar() {
    setCalendarMonth(firstOfMonth(currentDate));
    setSelectedDate(dayKey);
    window.requestAnimationFrame(() => {
      document.getElementById("home-calendar")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openCreateModal() {
    setSessionClassId(classes[0]?.id ?? "");
    setSessionDate(selectedDate);
    setSessionTime("");
    setDuration("60");
    setMeetUrl("");
    setWeekly(false);
    setEndsOn("");
    setCreateOpen(true);
  }

  function localStartsAt(date: string, time: string) {
    const value = new Date(date + "T" + time + ":00-03:00");
    if (Number.isNaN(value.getTime())) throw new Error("Informe uma data e um horário válidos.");
    return value.toISOString();
  }

  async function refreshSchedule() {
    invalidateCachedQueries("home:dashboard:");
    invalidateCachedQueries("calendar:month:");
    await Promise.all([refetchDashboard(), refetchMonth()]);
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !sessionClassId || !sessionDate || !sessionTime) return;
    setSaving(true);
    try {
      const selectedClass = classes.find((item) => item.id === sessionClassId);
      const url = meetUrl.trim() || selectedClass?.meet_url || null;
      if (!weekly) {
        const { error: saveError } = await supabase.from("class_sessions").insert({
          class_id: sessionClassId,
          starts_at: localStartsAt(sessionDate, sessionTime),
          duration_minutes: Number(duration),
          timezone: "America/Sao_Paulo",
          meet_url: url,
        });
        if (saveError) throw saveError;
        notify("Encontro adicionado à agenda.", "success");
      } else {
        if (!endsOn) throw new Error("Informe a data final da recorrência.");
        const cursor = new Date(sessionDate + "T12:00:00");
        const lastDate = new Date(endsOn + "T12:00:00");
        if (lastDate < cursor) throw new Error("A data final deve ser posterior à data inicial.");
        const occurrences: string[] = [];
        while (cursor <= lastDate && occurrences.length <= 52) {
          const dateKey = [cursor.getFullYear(), String(cursor.getMonth() + 1).padStart(2, "0"), String(cursor.getDate()).padStart(2, "0")].join("-");
          occurrences.push(localStartsAt(dateKey, sessionTime));
          cursor.setDate(cursor.getDate() + 7);
        }
        if (occurrences.length > 52) throw new Error("Limite de 52 encontros por recorrência.");
        const firstDate = new Date(sessionDate + "T12:00:00");
        const { data: rule, error: ruleError } = await supabase.from("recurrence_rules")
          .insert({
            class_id: sessionClassId,
            weekday: firstDate.getDay(),
            local_time: sessionTime + ":00",
            duration_minutes: Number(duration),
            timezone: "America/Sao_Paulo",
            starts_on: sessionDate,
            ends_on: endsOn,
            meet_url: url,
            active: true,
          })
          .select("id")
          .single();
        if (ruleError) throw ruleError;
        const rows = occurrences.map((starts_at) => ({
          class_id: sessionClassId,
          recurrence_rule_id: rule.id,
          starts_at,
          duration_minutes: Number(duration),
          timezone: "America/Sao_Paulo",
          meet_url: url,
        }));
        const { error: sessionsError } = await supabase.from("class_sessions").insert(rows);
        if (sessionsError) throw sessionsError;
        notify(occurrences.length + " encontros adicionados à agenda.", "success");
      }
      setCreateOpen(false);
      await refreshSchedule();
    } catch (cause) {
      notify(describeSupabaseError("Agendamento do encontro", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function rescheduleSession() {
    if (!supabase || !editingSession || !editDate || !editTime) return;
    setSaving(true);
    try {
      const { error: saveError } = await supabase.from("class_sessions")
        .update({ starts_at: localStartsAt(editDate, editTime) })
        .eq("id", editingSession.id);
      if (saveError) throw saveError;
      setEditingSession(null);
      setExpandedSessionId(null);
      notify("Encontro reagendado. Os outros encontros permanecem inalterados.", "success");
      await refreshSchedule();
    } catch (cause) {
      notify(describeSupabaseError("Reagendamento", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function cancelSession(session: CalendarSession) {
    if (!supabase || saving) return;
    const confirmed = await confirm({
      title: "Cancelar encontro?",
      description: "O encontro de " + session.class_name + " será cancelado. Esta ação não altera os outros encontros da turma.",
      confirmLabel: "Cancelar encontro",
      tone: "danger",
      icon: "fa-calendar-xmark",
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      const { error: saveError } = await supabase.from("class_sessions")
        .update({ status: "canceled" })
        .eq("id", session.id);
      if (saveError) throw saveError;
      setExpandedSessionId(null);
      notify("Encontro cancelado.", "success");
      await refreshSchedule();
    } catch (cause) {
      notify(describeSupabaseError("Cancelamento", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  function formatTime(value: string) {
    return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  return (
    <div className="page-stack home-page">
      <section className="dashboard-overview dashboard-overview--welcome" aria-label="Resumo do dia">
      <div className="dashboard-welcome dashboard-welcome--hero">
        <div className="dashboard-welcome__copy">
          <span className="dashboard-welcome__eyebrow">BUDDY CLASS · SEU PAINEL</span>
          <h1>Olá, {firstName}!</h1>
          <p>Acompanhe suas aulas e o que precisa da sua atenção hoje.</p>
        </div>
        <div className="dashboard-welcome__mascot-wrap" aria-hidden="true">
          <BuddyMascot size="small" decorative className="dashboard-welcome__mascot" />
        </div>
      </div>
      <div className="dashboard-metrics" aria-label="Resumo do dia" aria-busy={dashboardLoading || undefined}>
        <button type="button" className="metric-card metric-card--interactive" aria-label="Ver aulas de hoje no calendário" onClick={scrollToCalendar}>
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--blue" aria-hidden="true"><i className="fa-solid fa-calendar-check" /></span>
            <strong>{dashboardLoading ? "—" : dashboard.lessonsToday}</strong>
          </span>
          <span>Aulas de hoje</span>
        </button>
        <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir atividades pendentes de correção" onClick={() => onNavigate("Atividades")}>
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--violet" aria-hidden="true"><i className="fa-solid fa-pen-to-square" /></span>
            <strong>{dashboardLoading ? "—" : dashboard.pendingCorrections}</strong>
          </span>
          <span>Para corrigir</span>
        </button>
        <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir gestão de alunos ativos" onClick={() => onNavigate("Alunos")}>
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--green" aria-hidden="true"><i className="fa-solid fa-user-group" /></span>
            <strong>{dashboardLoading ? "—" : dashboard.activeStudents}</strong>
          </span>
          <span>Alunos ativos</span>
        </button>
      </div>
      </section>

      {error ? <p className="dashboard-error" role="alert">{error}</p> : null}

      <section className="dashboard-section" id="home-calendar">
        <div className="section-heading">
          <div><span className="section-heading__eyebrow">ACOMPANHAMENTO</span><h2>Calendário de encontros</h2></div>
        </div>
        <div className="dashboard-card dashboard-card--calendar">
          <MonthCalendar
            compact
            month={calendarMonth}
            sessions={calendarSessions}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onMonthChange={changeCalendarMonth}
            onAddSession={openCreateModal}
            loading={calendarLoading}
          />
          <div className="home-calendar__day">
            <div className="home-calendar__day-heading">
              <strong>{selectedDateLabel.charAt(0).toLocaleUpperCase("pt-BR") + selectedDateLabel.slice(1)}</strong>
              <span>{selectedSessions.length} encontro(s)</span>
            </div>
            {calendarLoading ? <p className="home-calendar__empty">Carregando encontros...</p> :
              selectedSessions.length ? (
                <div className="home-calendar__events home-calendar__events--managed">
                  {selectedSessions.map((session) => (
                    <article className="home-calendar__event-card" key={session.id}>
                      <div className="home-calendar__event">
                        <span className="home-calendar__event-time">{formatTime(session.starts_at)}</span>
                        <span className="home-calendar__event-title">
                          <span className="home-calendar__event-name">{session.class_name}</span>
                          {session.status !== "completed" ? (
                            <button
                              type="button"
                              className="home-calendar__event-edit"
                              aria-label={"Editar encontro de " + session.class_name}
                              aria-expanded={expandedSessionId===session.id}
                              onClick={()=>setExpandedSessionId(current=>current===session.id?null:session.id)}
                            >
                              <i className="fa-solid fa-pen" aria-hidden="true"/>
                            </button>
                          ) : null}
                        </span>
                        <span className="home-calendar__event-duration">{session.duration_minutes} min</span>
                        {session.meet_url ? <a href={session.meet_url} target="_blank" rel="noreferrer" aria-label={"Abrir Meet de " + session.class_name}><i className="fa-solid fa-video" /></a> : null}
                      </div>
                      {session.status !== "completed" && expandedSessionId===session.id ? (
                        <div className="home-calendar__event-actions">
                          <button type="button" onClick={() => {
                            setEditingSession(session);
                            setEditDate(dateForInput(session.starts_at));
                            setEditTime(formatTime(session.starts_at));
                            setExpandedSessionId(null);
                          }}>Reagendar</button>
                          <button type="button" className="is-danger" onClick={() => void cancelSession(session)}>Cancelar</button>
                        </div>
                      ) : session.status === "completed" ? <span className="home-calendar__completed">Encontro concluído</span> : null}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon="fa-calendar-day" title="Nenhum encontro neste dia" description="Selecione outra data ou use o botão + para adicionar um encontro." />
              )}
          </div>
        </div>
      </section>

      {createOpen ? (
        <Modal
          title="Novo encontro"
          description="Escolha a turma, a data e o horário para adicionar à agenda."
          eyebrow="CALENDÁRIO"
          icon="fa-calendar-plus"
          className="agenda-create-modal"
          onClose={() => { if (!saving) setCreateOpen(false); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancelar</Button>
              <Button type="submit" form="home-create-session-form" isLoading={saving} loadingLabel="Agendando..." disabled={!classes.length || classesLoading}>Adicionar encontro</Button>
            </>
          }
        >
          <form id="home-create-session-form" className="modal-form" onSubmit={createSession}>
            <FormField label="Turma" htmlFor="home-session-class">
              <select id="home-session-class" value={sessionClassId} onChange={(event) => setSessionClassId(event.target.value)} required disabled={classesLoading}>
                <option value="">Selecione uma turma</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </FormField>
            <div className="form-datetime-grid">
              <FormField label="Data" htmlFor="home-session-date">
                <input id="home-session-date" type="date" value={sessionDate} onChange={(event) => setSessionDate(event.target.value)} required />
              </FormField>
              <FormField label="Horário" htmlFor="home-session-time">
                <input id="home-session-time" type="time" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)} required />
              </FormField>
            </div>
            <FormField label="Duração" htmlFor="home-session-duration">
              <select id="home-session-duration" value={duration} onChange={(event) => setDuration(event.target.value)}>
                <option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option>
                <option value="90">1h30</option><option value="120">2 horas</option>
              </select>
            </FormField>
            <label className="agenda-repeat-toggle">
              <input type="checkbox" checked={weekly} onChange={(event) => setWeekly(event.target.checked)} />
              Repetir semanalmente
            </label>
            {weekly ? (
              <FormField label="Repetir até" htmlFor="home-session-end-date" hint="Até 52 encontros. Cada sessão poderá ser reagendada sem alterar as demais.">
                <input id="home-session-end-date" type="date" min={sessionDate} value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required />
              </FormField>
            ) : null}
            <FormField label="Link do Meet" htmlFor="home-session-meet" optional>
              <input id="home-session-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
            </FormField>
          </form>
        </Modal>
      ) : null}

      {editingSession ? (
        <Modal
          title="Reagendar encontro"
          description="Altere somente este encontro. Os demais encontros da turma permanecerão inalterados."
          eyebrow="CALENDÁRIO"
          icon="fa-calendar-days"
          onClose={() => { if (!saving) setEditingSession(null); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setEditingSession(null)} disabled={saving}>Voltar</Button>
              <Button type="submit" form="home-reschedule-session-form" isLoading={saving} loadingLabel="Salvando...">Salvar alteração</Button>
            </>
          }
        >
          <form id="home-reschedule-session-form" className="modal-form" onSubmit={(event) => { event.preventDefault(); void rescheduleSession(); }}>
            <FormField label="Nova data" htmlFor="home-reschedule-date">
              <input id="home-reschedule-date" type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} required />
            </FormField>
            <FormField label="Novo horário" htmlFor="home-reschedule-time">
              <input id="home-reschedule-time" type="time" value={editTime} onChange={(event) => setEditTime(event.target.value)} required />
            </FormField>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
