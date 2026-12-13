import { useEffect, useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { useMonthlyClassSessions } from "../../../../lib/useMonthlyClassSessions";
import { MonthCalendar, localDateKey } from "../../../../components/ui/MonthCalendar";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { Modal } from "../../../../components/ui/Modal";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";

type ClassOption = { id: string; name: string; meet_url: string | null };
type ClassSession = { id: string; class_id: string; starts_at: string; duration_minutes: number; meet_url: string | null; status: string };

function dateForInput(value: string) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function firstOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function AgendaPage() {
  const now = new Date();
  const todayKey = localDateKey(now);
  const [calendarMonth, setCalendarMonth] = useState(() => firstOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [createOpen, setCreateOpen] = useState(false);

  const { data: classes = [], isLoading: classesLoading, error: classesError } = useCachedQuery<ClassOption[]>(
    "agenda:classes",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const { data, error } = await supabase.from("classes").select("id,name,meet_url").order("name");
      if (error) throw error;
      return (data ?? []) as ClassOption[];
    },
    60_000,
  );

  const { data: monthSessions = [], isLoading: sessionsLoading, error: sessionsError, refetch: refetchMonth } =
    useMonthlyClassSessions(calendarMonth);

  const { data: upcomingCount = 0, isLoading: countLoading, error: countError, refetch: refetchUpcomingCount } =
    useCachedQuery<number>(
      "agenda:upcoming-count:" + todayKey,
      async () => {
        if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
        const { count, error } = await supabase.from("class_sessions")
          .select("id", { count: "exact", head: true })
          .gte("starts_at", new Date().toISOString())
          .neq("status", "canceled");
        if (error) throw error;
        return count ?? 0;
      },
      60_000,
    );

  const [classId, setClassId] = useState("");
  const [sessionDate, setSessionDate] = useState(todayKey);
  const [sessionTime, setSessionTime] = useState("");
  const [duration, setDuration] = useState("60");
  const [meetUrl, setMeetUrl] = useState("");
  const [weekly, setWeekly] = useState(false);
  const [endsOn, setEndsOn] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const { confirm, notify } = useFeedback();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!classId && classes[0]) setClassId(classes[0].id);
  }, [classes, classId]);

  const selectedSessions = monthSessions.filter((session) =>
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

  function openCreateModal() {
    setSessionDate(selectedDate);
    setSessionTime("");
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
    invalidateCachedQueries("agenda:upcoming-count:");
    await Promise.all([refetchMonth(), refetchUpcomingCount()]);
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !classId || !sessionDate || !sessionTime) return;
    setSaving(true);
    try {
      const selectedClass = classes.find((item) => item.id === classId);
      const url = meetUrl.trim() || selectedClass?.meet_url || null;
      if (!weekly) {
        const { error: saveError } = await supabase.from("class_sessions").insert({
          class_id: classId,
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
            class_id: classId,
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
          class_id: classId,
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
      setSessionDate(todayKey);
      setSessionTime("");
      setMeetUrl("");
      setEndsOn("");
      setWeekly(false);
      await refreshSchedule();
    } catch (cause) {
      notify(describeSupabaseError("Agendamento do encontro", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function rescheduleSession(id: string) {
    if (!supabase || !editDate || !editTime) return;
    setSaving(true);
    try {
      const { error: saveError } = await supabase.from("class_sessions")
        .update({ starts_at: localStartsAt(editDate, editTime) })
        .eq("id", id);
      if (saveError) throw saveError;
      setEditingId(null);
      notify("Somente este encontro foi reagendado; os outros permanecem inalterados.", "success");
      await refreshSchedule();
    } catch (cause) {
      notify(describeSupabaseError("Reagendamento", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function cancelSession(session: ClassSession) {
    if (!supabase || saving) return;
    const selectedClass = classes.find((item) => item.id === session.class_id);
    const confirmed = await confirm({
      title: "Cancelar encontro?",
      description: "O encontro de " + (selectedClass?.name ?? "Turma") + " será cancelado. As outras sessões da recorrência permanecerão inalteradas.",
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
      notify("Encontro cancelado. Os outros permanecem inalterados.", "success");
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

  const pageAction = (
    <Button type="button" onClick={openCreateModal} aria-label="Adicionar novo encontro">
      <i className="fa-solid fa-plus" aria-hidden="true" />
      <span>Novo</span>
    </Button>
  );

  return (
    <section className="feature-page agenda-page">
      <PageTitle
        title="Agenda"
        count={countLoading ? undefined : upcomingCount}
        countLabel="próximos encontros"
        action={pageAction}
      />

      {classesError ? <p className="inline-error" role="alert">{describeSupabaseError("Carregamento das turmas", classesError)}</p> : null}
      {countError ? <p className="inline-error" role="alert">{describeSupabaseError("Contagem dos próximos encontros", countError)}</p> : null}
      {sessionsError ? <p className="inline-error" role="alert">{describeSupabaseError("Carregamento do calendário", sessionsError)}</p> : null}

      <section className="feature-panel agenda-calendar-panel">
        <MonthCalendar
          month={calendarMonth}
          sessions={monthSessions}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onMonthChange={changeCalendarMonth}
          loading={sessionsLoading}
        />
        <div className="agenda-selected-day">
          <div className="agenda-selected-day__heading">
            <div>
              <span className="section-heading__eyebrow">ENCONTROS DO DIA</span>
              <h2>{selectedDateLabel.charAt(0).toLocaleUpperCase("pt-BR") + selectedDateLabel.slice(1)}</h2>
            </div>
            <span className="page-count">{selectedSessions.length}</span>
          </div>

          {sessionsLoading ? <p className="agenda-day-message">Carregando encontros...</p> :
            selectedSessions.length === 0 ? (
              <EmptyState icon="fa-calendar-day" title="Nenhum encontro neste dia" description="Selecione outra data ou use o botão + para agendar um encontro." />
            ) : (
              <div className="agenda-day-sessions">
                {selectedSessions.map((session) => (
                  <article className="agenda-day-session" key={session.id}>
                    <div className="agenda-day-session__time">
                      <strong>{formatTime(session.starts_at)}</strong>
                      <small>{session.duration_minutes} min</small>
                    </div>
                    <div className="agenda-day-session__copy">
                      <strong>{classes.find((item) => item.id === session.class_id)?.name ?? session.class_name}</strong>
                      <span>{session.meet_url ? "Google Meet disponível" : "Encontro agendado"}</span>
                    </div>
                    {session.meet_url ? <a className="agenda-day-session__meet" href={session.meet_url} target="_blank" rel="noreferrer" aria-label="Abrir Google Meet"><i className="fa-solid fa-video" /></a> : null}
                    {session.status !== "completed" ? (
                      <div className="agenda-day-session__actions">
                        <button type="button" className="text-button" onClick={() => {
                          setEditingId(session.id);
                          setEditDate(dateForInput(session.starts_at));
                          setEditTime(formatTime(session.starts_at));
                        }}>Reagendar</button>
                        <button type="button" className="text-button text-button--danger" onClick={() => void cancelSession(session)}>Cancelar</button>
                      </div>
                    ) : <span className="status-pill">Concluída</span>}
                  </article>
                ))}
              </div>
            )}
        </div>
      </section>

      {createOpen ? (
        <Modal
          title="Novo encontro"
          description="Escolha a turma, a data e o horário para adicionar à agenda."
          eyebrow="AGENDA"
          icon="fa-calendar-plus"
          className="agenda-create-modal"
          onClose={() => { if (!saving) setCreateOpen(false); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancelar</Button>
              <Button type="submit" form="create-session-form" isLoading={saving} loadingLabel="Agendando..." disabled={!classes.length || classesLoading}>Adicionar encontro</Button>
            </>
          }
        >
          <form id="create-session-form" className="modal-form" onSubmit={createSession}>
            <FormField label="Turma" htmlFor="session-class">
              <select id="session-class" value={classId} onChange={(event) => setClassId(event.target.value)} required disabled={classesLoading}>
                <option value="">Selecione uma turma</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </FormField>
            <div className="form-datetime-grid">
              <FormField label="Data" htmlFor="session-date">
                <input id="session-date" type="date" value={sessionDate} onChange={(event) => setSessionDate(event.target.value)} required />
              </FormField>
              <FormField label="Horário" htmlFor="session-time">
                <input id="session-time" type="time" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)} required />
              </FormField>
            </div>
            <FormField label="Duração" htmlFor="session-duration">
              <select id="session-duration" value={duration} onChange={(event) => setDuration(event.target.value)}>
                <option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option>
                <option value="90">1h30</option><option value="120">2 horas</option>
              </select>
            </FormField>
            <label className="agenda-repeat-toggle">
              <input type="checkbox" checked={weekly} onChange={(event) => setWeekly(event.target.checked)} />
              Repetir semanalmente
            </label>
            {weekly ? (
              <FormField label="Repetir até" htmlFor="session-end-date" hint="Até 52 encontros. Cada sessão poderá ser reagendada sem alterar as demais.">
                <input id="session-end-date" type="date" min={sessionDate} value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required />
              </FormField>
            ) : null}
            <FormField label="Link do Meet" htmlFor="session-meet" optional>
              <input id="session-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
            </FormField>
          </form>
        </Modal>
      ) : null}

      {editingId ? (
        <Modal
          title="Reagendar encontro"
          description="Altere somente esta sessão. Os outros encontros da recorrência não serão modificados."
          eyebrow="AGENDA"
          icon="fa-calendar-pen"
          onClose={() => { if (!saving) setEditingId(null); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setEditingId(null)} disabled={saving}>Voltar</Button>
              <Button type="submit" form="reschedule-session-form" isLoading={saving} loadingLabel="Salvando...">Salvar alteração</Button>
            </>
          }
        >
          <form id="reschedule-session-form" className="modal-form" onSubmit={(event) => { event.preventDefault(); if (editingId) void rescheduleSession(editingId); }}>
            <FormField label="Nova data" htmlFor="reschedule-date">
              <input id="reschedule-date" type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} required />
            </FormField>
            <FormField label="Novo horário" htmlFor="reschedule-time">
              <input id="reschedule-time" type="time" value={editTime} onChange={(event) => setEditTime(event.target.value)} required />
            </FormField>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
