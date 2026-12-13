import { describeSupabaseError } from "../../../../lib/supabaseError";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { Modal } from "../../../../components/ui/Modal";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";

type ClassOption = { id: string; name: string; meet_url: string | null };
type ClassSession = { id: string; class_id: string; recurrence_rule_id: string | null; starts_at: string; duration_minutes: number; meet_url: string | null; status: string };
type AgendaData = { classes: ClassOption[]; sessions: ClassSession[] };

function dateForInput(value: string) { const date = new Date(value); return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-"); }

export function AgendaPage() {
  const { data, isLoading: loading, error: queryError, refetch } = useCachedQuery<AgendaData>(
    "agenda:overview",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const [classResult, sessionResult] = await Promise.all([
        supabase.from("classes").select("id,name,meet_url").order("name"),
        supabase.from("class_sessions")
          .select("id,class_id,recurrence_rule_id,starts_at,duration_minutes,meet_url,status")
          .gte("starts_at", new Date(Date.now() - 86400000).toISOString())
          .order("starts_at")
          .limit(50),
      ]);
      if (classResult.error) throw classResult.error;
      if (sessionResult.error) throw sessionResult.error;
      return {
        classes: (classResult.data ?? []) as ClassOption[],
        sessions: (sessionResult.data ?? []) as ClassSession[],
      };
    },
    60_000,
  );

  const classes = data?.classes ?? [];
  const sessions = data?.sessions ?? [];
  const [classId, setClassId] = useState("");
  const [sessionDate, setSessionDate] = useState("");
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
  const [mutationError, setMutationError] = useState("");
  const error = queryError
    ? describeSupabaseError("Carregamento da agenda", queryError)
    : "";

  useEffect(() => {
    if (!classId && classes[0]) setClassId(classes[0].id);
  }, [classes, classId]);

  function localStartsAt(date: string, time: string) {
    const value = new Date(date + "T" + time + ":00-03:00");
    if (Number.isNaN(value.getTime())) throw new Error("Informe uma data e um horário válidos.");
    return value.toISOString();
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !classId || !sessionDate || !sessionTime) return;
    setSaving(true); setMutationError(""); setNotice("");
    try {
      const selected = classes.find((item) => item.id === classId);
      const url = meetUrl.trim() || selected?.meet_url || null;
      if (!weekly) {
        const { error: saveError } = await supabase.from("class_sessions").insert({ class_id: classId, starts_at: localStartsAt(sessionDate, sessionTime), duration_minutes: Number(duration), timezone: "America/Sao_Paulo", meet_url: url });
        if (saveError) throw saveError;
        notify("Aula agendada.", "success");
      } else {
        if (!endsOn) throw new Error("Informe a data final da recorrência.");
        const cursor = new Date(sessionDate + "T12:00:00");
        const lastDate = new Date(endsOn + "T12:00:00");
        if (lastDate < cursor) throw new Error("A data final deve ser posterior à data inicial.");
        const occurrences: string[] = [];
        while (cursor <= lastDate && occurrences.length <= 52) {
          const dateKey = [cursor.getFullYear(), String(cursor.getMonth()+1).padStart(2,"0"), String(cursor.getDate()).padStart(2,"0")].join("-");
          occurrences.push(localStartsAt(dateKey, sessionTime)); cursor.setDate(cursor.getDate()+7);
        }
        if (occurrences.length > 52) throw new Error("Limite de 52 encontros por recorrência.");
        const firstDate = new Date(sessionDate + "T12:00:00");
        const { data: rule, error: ruleError } = await supabase.from("recurrence_rules").insert({ class_id: classId, weekday: firstDate.getDay(), local_time: sessionTime + ":00", duration_minutes: Number(duration), timezone: "America/Sao_Paulo", starts_on: sessionDate, ends_on: endsOn, meet_url: url, active: true }).select("id").single();
        if (ruleError) throw ruleError;
        const rows = occurrences.map((starts_at) => ({ class_id: classId, recurrence_rule_id: rule.id, starts_at, duration_minutes: Number(duration), timezone: "America/Sao_Paulo", meet_url: url }));
        const { error: sessionsError } = await supabase.from("class_sessions").insert(rows);
        if (sessionsError) throw sessionsError;
        notify(occurrences.length + " encontros criados. Cada sessão pode ser alterada separadamente.", "success");
      }
      setSessionDate(""); setSessionTime(""); setMeetUrl(""); setEndsOn(""); setWeekly(false);
      invalidateCachedQueries("home:dashboard:"); await refetch();
    } catch (cause) { setMutationError(describeSupabaseError("Agendamento da aula", cause)); }
    finally { setSaving(false); }
  }

  async function rescheduleSession(id: string) {
    if (!supabase || !editDate || !editTime) return;
    setSaving(true);
    try {
      const { error: saveError } = await supabase.from("class_sessions").update({ starts_at: localStartsAt(editDate, editTime) }).eq("id", id);
      if (saveError) throw saveError;
      setEditingId(null); notify("Somente esta sessão foi reagendada; as demais permanecem inalteradas.", "success");
      invalidateCachedQueries("home:dashboard:"); await refetch();
    } catch (cause) { setMutationError(describeSupabaseError("Reagendamento", cause)); }
    finally { setSaving(false); }
  }

  async function cancelSession(session: ClassSession) {
    if (!supabase || saving) return;
    const confirmed = await confirm({
      title: "Cancelar encontro?",
      description: "O encontro de " + className(session.class_id) + " será cancelado. As outras sessões da recorrência permanecerão inalteradas.",
      confirmLabel: "Cancelar encontro",
      tone: "danger",
      icon: "fa-calendar-xmark",
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      const { error: saveError } = await supabase.from("class_sessions").update({ status: "canceled" }).eq("id", session.id);
      if (saveError) throw saveError;
      notify("Encontro cancelado. As outras sessões permanecem inalteradas.", "success");
      invalidateCachedQueries("home:dashboard:");
      await refetch();
    } catch (cause) {
      notify(describeSupabaseError("Cancelamento", cause), "error");
    } finally {
      setSaving(false);
    }
  }
  const className = (id: string) => classes.find((item) => item.id === id)?.name ?? "Turma";

  return (
    <section className="feature-page">
      <PageTitle title="Agenda" />
      <div className="agenda-layout">
        <form className="feature-panel form-panel" onSubmit={createSession}>
          <div className="form-panel__heading">
            <span className="form-panel__icon"><i className="fa-solid fa-calendar-plus" /></span>
            <div><h2>Novo encontro</h2></div>
          </div>
          <FormField label="Turma" htmlFor="session-class">
            <select id="session-class" value={classId} onChange={(event) => setClassId(event.target.value)} required>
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
          <label className="agenda-repeat-toggle"><input type="checkbox" checked={weekly} onChange={(event) => setWeekly(event.target.checked)} /> Repetir semanalmente</label>
          {weekly ? <FormField label="Repetir até" htmlFor="session-end-date" hint="Até 52 encontros. Cada sessão poderá ser reagendada sem alterar as demais.">
            <input id="session-end-date" type="date" min={sessionDate} value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required />
          </FormField> : null}
          <FormField label="Link do Meet" htmlFor="session-meet" optional>
            <input id="session-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
          </FormField>
          {error ? <p className="inline-error" role="alert">{error}</p> : null}
          {mutationError ? <p className="inline-error" role="alert">{mutationError}</p> : null}
          <Button type="submit" isLoading={saving} loadingLabel="Agendando..." disabled={!classes.length}>Agendar aula</Button>
        </form>

        <section className="feature-panel agenda-list-panel">
          <div className="panel-heading"><div><span className="section-heading__eyebrow">CALENDÁRIO</span><h2>Próximos encontros</h2></div><span className="page-count">{sessions.length}</span></div>
          {queryError && data ? <p className="inline-error" role="alert">A atualização falhou; mostrando os dados salvos anteriormente. {error}</p> : null}
          {loading ? <ListSkeleton rows={4} /> :
            !data && queryError ? <p className="inline-error" role="alert">{error}</p> :
            sessions.length === 0 ? <EmptyState icon="fa-calendar-day" title="Nenhuma aula agendada" description="Crie um encontro no formulário para começar." /> :
            <div className="session-list">
              {sessions.map((item) => (
                <article className="session-row" key={item.id}>
                  <span className="session-row__date">
                    <strong>{new Date(item.starts_at).toLocaleDateString("pt-BR", { day: "2-digit" })}</strong>
                    <small>{new Date(item.starts_at).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</small>
                  </span>
                  <span className="session-row__copy">
                    <strong>{className(item.class_id)}</strong>
                    <small>{new Date(item.starts_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {item.duration_minutes} min{item.meet_url ? " · Meet configurado" : ""}</small>
                  </span>
                  <span className="status-pill">{item.status === "canceled" ? "Cancelada" : item.status === "completed" ? "Concluída" : "Agendada"}</span>
                  {item.status !== "canceled" && item.status !== "completed" ? <div className="session-row__actions"><button type="button" className="text-button" onClick={() => { setEditingId(item.id); setEditDate(dateForInput(item.starts_at)); setEditTime(new Date(item.starts_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",hour12:false})); }}>Reagendar</button><button type="button" className="text-button text-button--danger" onClick={() => void cancelSession(item)}>Cancelar</button></div> : null}
                </article>
              ))}
            </div>}
        </section>
      </div>
      {editingId ? (
        <Modal
          title="Reagendar encontro"
          description="Altere somente esta sessão. Os outros encontros da recorrência não serão modificados."
          eyebrow="AGENDA"
          icon="fa-calendar-pen"
          onClose={() => setEditingId(null)}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setEditingId(null)}>Voltar</Button>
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
