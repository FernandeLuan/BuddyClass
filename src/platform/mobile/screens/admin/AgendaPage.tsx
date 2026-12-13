import { describeSupabaseError } from "../../../../lib/supabaseError";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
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
  const [notice, setNotice] = useState("");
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
        setNotice("Aula agendada.");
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
        setNotice(occurrences.length + " encontros criados. Cada sessão pode ser alterada separadamente.");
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
      setEditingId(null); setNotice("Somente esta sessão foi reagendada; as demais permanecem inalteradas.");
      invalidateCachedQueries("home:dashboard:"); await refetch();
    } catch (cause) { setMutationError(describeSupabaseError("Reagendamento", cause)); }
    finally { setSaving(false); }
  }

  async function cancelSession(id: string) {
    if (!supabase) return; setSaving(true);
    try {
      const { error: saveError } = await supabase.from("class_sessions").update({ status: "canceled" }).eq("id", id);
      if (saveError) throw saveError;
      setNotice("Sessão cancelada sem alterar as outras ocorrências."); invalidateCachedQueries("home:dashboard:"); await refetch();
    } catch (cause) { setMutationError(describeSupabaseError("Cancelamento", cause)); }
    finally { setSaving(false); }
  }
  const className = (id: string) => classes.find((item) => item.id === id)?.name ?? "Turma";

  return (
    <section className="feature-page">
      <PageTitle title="Agenda" />
      {notice ? <p className="inline-success" role="status">{notice}</p> : null}
      <div className="agenda-layout">
        <form className="feature-panel form-panel" onSubmit={createSession}>
          <div className="form-panel__heading">
            <span className="form-panel__icon"><i className="fa-solid fa-calendar-plus" /></span>
            <div><h2>Novo encontro</h2></div>
          </div>
          <label htmlFor="session-class">Turma</label>
          <select id="session-class" value={classId} onChange={(event) => setClassId(event.target.value)} required>
            <option value="">Selecione uma turma</option>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>

          <div className="form-datetime-grid">
            <div>
              <label htmlFor="session-date">Data</label>
              <input id="session-date" type="date" value={sessionDate} onChange={(event) => setSessionDate(event.target.value)} required />
            </div>
            <div>
              <label htmlFor="session-time">Horário</label>
              <input id="session-time" type="time" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)} required />
            </div>
          </div>

          <label htmlFor="session-duration">Duração</label>
          <select id="session-duration" value={duration} onChange={(event) => setDuration(event.target.value)}>
            <option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option>
            <option value="90">1h30</option><option value="120">2 horas</option>
          </select>
          <label className="agenda-repeat-toggle"><input type="checkbox" checked={weekly} onChange={(event) => setWeekly(event.target.checked)} /> Repetir semanalmente</label>
          {weekly ? <><label htmlFor="session-end-date">Repetir até</label><input id="session-end-date" type="date" min={sessionDate} value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required /><small className="form-hint">Até 52 encontros. Cada sessão poderá ser reagendada sem alterar as demais.</small></> : null}
          <label htmlFor="session-meet">Link do Meet (opcional)</label>
          <input id="session-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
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
                  {item.status !== "canceled" && item.status !== "completed" ? <div className="session-row__actions"><button type="button" className="text-button" onClick={() => { setEditingId(item.id); setEditDate(dateForInput(item.starts_at)); setEditTime(new Date(item.starts_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",hour12:false})); }}>Reagendar</button><button type="button" className="text-button text-button--danger" onClick={() => void cancelSession(item.id)}>Cancelar</button></div> : null}
                  {editingId === item.id ? <form className="session-reschedule" onSubmit={(event) => { event.preventDefault(); void rescheduleSession(item.id); }}><label>Nova data<input type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} required /></label><label>Novo horário<input type="time" value={editTime} onChange={(event) => setEditTime(event.target.value)} required /></label><Button type="submit" isLoading={saving} loadingLabel="Salvando...">Salvar</Button><Button type="button" variant="ghost" onClick={() => setEditingId(null)}>Fechar</Button></form> : null}
                </article>
              ))}
            </div>}
        </section>
      </div>
    </section>
  );
}
