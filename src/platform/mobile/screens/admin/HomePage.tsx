import { useEffect, useState, type FormEvent } from "react";
import type { AdminPage } from "../../../../app/types";
import { MonthCalendar, localDateKey, type CalendarSession } from "../../../../components/ui/MonthCalendar";
import { useMonthlyClassSessions } from "../../../../lib/useMonthlyClassSessions";
import { getClassOptions, createClassSession, rescheduleClassSession, cancelClassSession } from "../../../../features/classes/data";
import { getDashboardSummary, type DashboardSummary } from "../../../../features/dashboard/data";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { FormField } from "../../../../components/ui/FormField";
import { FormModal } from "../../../../components/ui/FormModal";
import { CalendarEventExport } from "../../../../components/calendar/CalendarEventExport";

type DashboardData = DashboardSummary;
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
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [sessionClassId, setSessionClassId] = useState("");
  const [sessionDate, setSessionDate] = useState(dayKey);
  const [sessionTime, setSessionTime] = useState("");
  const [duration, setDuration] = useState("60");
  const [meetUrl, setMeetUrl] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editDuration, setEditDuration] = useState("60");
  const [editMeetUrl, setEditMeetUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const { confirm, notify } = useFeedback();

  const {
    data: dashboardData,
    isLoading: dashboardLoading,
    error: dashboardError,
    refetch: refetchDashboard,
  } = useCachedQuery<DashboardData>(
    "home:dashboard:" + dayKey,
    () => getDashboardSummary(currentDate),
    60_000,
  );

  const { data: calendarSessions = [], isLoading: calendarLoading, error: calendarError, refetch: refetchMonth } =
    useMonthlyClassSessions(calendarMonth);
  const { data: classes = [], isLoading: classesLoading, error: classesError } = useCachedQuery<ClassOption[]>(
    "classes:select-options",
    getClassOptions,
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
  const visibleSessions = showAllSessions ? selectedSessions : selectedSessions.slice(0, 1);

  useEffect(() => {
    setShowAllSessions(false);
  }, [selectedDate]);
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
    setCreateOpen(true);
  }

  async function refreshSchedule() {
    invalidateCachedQueries("home:dashboard:");
    invalidateCachedQueries("calendar:month:");
    await Promise.all([refetchDashboard(), refetchMonth()]);
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionClassId || !sessionDate || !sessionTime) return;
    setSaving(true);
    try {
      const selectedClass = classes.find((item) => item.id === sessionClassId);
      const url = meetUrl.trim() || selectedClass?.meet_url || null;
      await createClassSession({
        classId: sessionClassId,
        date: sessionDate,
        time: sessionTime,
        durationMinutes: Number(duration),
        meetUrl: url,
      });
      notify("Encontro avulso adicionado à agenda.", "success");
      setCreateOpen(false);
      await refreshSchedule();
    } catch (cause) {
      notify(describeSupabaseError("Agendamento do encontro", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function rescheduleSession() {
    if (!editingSession || !editDate || !editTime) return;
    setSaving(true);
    try {
      await rescheduleClassSession(editingSession.id, editDate, editTime, Number(editDuration), editMeetUrl.trim() || null);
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
    if (saving) return;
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
      await cancelClassSession(session.id);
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
          {calendarLoadError ? <p className="inline-error" role="alert">{calendarLoadError}</p> : selectedSessions.length > 0 ? (
          <div className="home-calendar__day">
            <div className="home-calendar__day-heading">
              <strong>{selectedDateLabel.charAt(0).toLocaleUpperCase("pt-BR") + selectedDateLabel.slice(1)}</strong>
              <span>{selectedSessions.length} encontro(s)</span>
            </div>
            {calendarLoading ? <p className="home-calendar__empty">Carregando encontros...</p> :
              selectedSessions.length ? (
                <div className="home-calendar__events-wrap">
                <div className="home-calendar__events home-calendar__events--managed">
                  {visibleSessions.map((session) => (
                    <article className="home-calendar__event-card" key={session.id}>
                      <div className="home-calendar__event">
                        <span className="home-calendar__event-time">{formatTime(session.starts_at)}</span>
                        <span className="home-calendar__event-title">
                          <span className="home-calendar__event-title-main">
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
                        </span>
                        {session.meet_url && session.status === "scheduled" ? (
                          <a className="home-calendar__event-join" href={session.meet_url} target="_blank" rel="noopener noreferrer" aria-label={"Entrar no encontro de " + session.class_name}>
                            <i className="fa-solid fa-video" aria-hidden="true"/><span>Entrar</span>
                          </a>
                        ) : <span aria-hidden="true"/>}
                      </div>
                      <CalendarEventExport title={"Aula: " + session.class_name} startsAt={session.starts_at} durationMinutes={session.duration_minutes} description={session.meet_url ? "Link da aula: " + session.meet_url : "Aula agendada no Buddy Class."} />
                      {session.status !== "completed" && expandedSessionId===session.id ? (
                        <div className="home-calendar__event-actions">
                          <button type="button" onClick={() => {
                            setEditingSession(session);
                            setEditDate(dateForInput(session.starts_at));
                            setEditTime(formatTime(session.starts_at));
                            setEditDuration(String(session.duration_minutes));
                            setEditMeetUrl(session.meet_url ?? "");
                            setExpandedSessionId(null);
                          }}>Reagendar</button>
                          <button type="button" className="is-danger" onClick={() => void cancelSession(session)}>Cancelar</button>
                        </div>
                      ) : session.status === "completed" ? <span className="home-calendar__completed">Encontro concluído</span> : null}
                    </article>
                  ))}
                </div>
                {selectedSessions.length > 1 ? (
                  <button type="button" className="home-calendar__show-more"
                    aria-expanded={showAllSessions}
                    onClick={() => setShowAllSessions((current) => !current)}>
                    {showAllSessions ? "Ver menos" : "Ver mais (" + (selectedSessions.length - 1) + ")"}
                    <i className={"fa-solid " + (showAllSessions ? "fa-chevron-up" : "fa-chevron-down")} aria-hidden="true"/>
                  </button>
                ) : null}
                </div>
              ) : null}
          </div>
          ) : null}
        </div>
      </section>

      {createOpen ? (
        <FormModal
          title="Novo encontro"
          description="Adicione uma aula avulsa à agenda. Para horários semanais, configure a recorrência dentro dos detalhes da turma."
          eyebrow="CALENDÁRIO"
          icon="fa-calendar-plus"
          className="agenda-create-modal"
          formId="home-create-session-form"
          onSubmit={createSession}
          onClose={() => { if (!saving) setCreateOpen(false); }}
          isSaving={saving}
          loadingLabel="Agendando..."
          submitLabel="Adicionar encontro"
          disabledSubmit={!classes.length || classesLoading || !sessionClassId || !sessionDate || !sessionTime}
        >
          <FormField label="Turma" htmlFor="home-session-class">
            <select id="home-session-class" value={sessionClassId} onChange={(event) => setSessionClassId(event.target.value)} required disabled={classesLoading}>
              <option value="">Selecione uma turma</option>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </FormField>
          <div className="form-datetime-grid">
            <FormField label="Data" htmlFor="home-session-date">
              <input id="home-session-date" type="date" value={sessionDate} onChange={(event) => setSessionDate(event.target.value)} required/>
            </FormField>
            <FormField label="Horário" htmlFor="home-session-time">
              <input id="home-session-time" type="time" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)} required/>
            </FormField>
          </div>
          <FormField label="Duração" htmlFor="home-session-duration">
            <select id="home-session-duration" value={duration} onChange={(event) => setDuration(event.target.value)}>
              <option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option>
              <option value="90">1h30</option><option value="120">2 horas</option>
            </select>
          </FormField>
          <FormField label="Link do Meet" htmlFor="home-session-meet" optional>
            <input id="home-session-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..."/>
          </FormField>
        </FormModal>
      ) : null}

      {editingSession ? (
        <FormModal
          title="Editar encontro"
          description="Altere a data, o horário, a duração ou o link deste encontro. Os demais encontros da turma não serão modificados."
          eyebrow="CALENDÁRIO"
          icon="fa-calendar-days"
          formId="home-reschedule-session-form"
          onSubmit={(event) => { event.preventDefault(); void rescheduleSession(); }}
          onClose={() => { if (!saving) setEditingSession(null); }}
          isSaving={saving}
          loadingLabel="Salvando..."
          submitLabel="Salvar alteração"
          disabledSubmit={!editDate || !editTime}
        >
          <FormField label="Nova data" htmlFor="home-reschedule-date">
            <input id="home-reschedule-date" type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} required/>
          </FormField>
          <FormField label="Novo horário" htmlFor="home-reschedule-time">
            <input id="home-reschedule-time" type="time" value={editTime} onChange={(event) => setEditTime(event.target.value)} required/>
          </FormField>
          <FormField label="Duração" htmlFor="home-reschedule-duration">
            <select id="home-reschedule-duration" value={editDuration} onChange={(event) => setEditDuration(event.target.value)}>
              <option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option>
              <option value="90">1h30</option><option value="120">2 horas</option>
            </select>
          </FormField>
          <FormField label="Link do Meet" htmlFor="home-reschedule-meet" optional>
            <input id="home-reschedule-meet" type="url" value={editMeetUrl} onChange={(event) => setEditMeetUrl(event.target.value)} placeholder="https://meet.google.com/..."/>
          </FormField>
        </FormModal>
      ) : null}

    </div>
  );
}
