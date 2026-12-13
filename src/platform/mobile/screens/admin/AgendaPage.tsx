import { describeSupabaseError } from "../../../../lib/supabaseError";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";

type ClassOption = { id: string; name: string; meet_url: string | null };
type ClassSession = { id: string; class_id: string; starts_at: string; duration_minutes: number; meet_url: string | null; status: string };
type AgendaData = { classes: ClassOption[]; sessions: ClassSession[] };

export function AgendaPage() {
  const { data, isLoading: loading, error: queryError, refetch } = useCachedQuery<AgendaData>(
    "agenda:overview",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const [classResult, sessionResult] = await Promise.all([
        supabase.from("classes").select("id,name,meet_url").order("name"),
        supabase.from("class_sessions")
          .select("id,class_id,starts_at,duration_minutes,meet_url,status")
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
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const error = queryError
    ? describeSupabaseError("Carregamento da agenda", queryError)
    : "";

  useEffect(() => {
    if (!classId && classes[0]) setClassId(classes[0].id);
  }, [classes, classId]);

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !classId || !sessionDate || !sessionTime) return;
    setSaving(true);
    setMutationError("");
    try {
      const selected = classes.find((item) => item.id === classId);
      const startsAt = new Date(`${sessionDate}T${sessionTime}:00`);
      if (Number.isNaN(startsAt.getTime())) throw new Error("Informe uma data e um horário válidos.");

      const { error: saveError } = await supabase.from("class_sessions").insert({
        class_id: classId,
        starts_at: startsAt.toISOString(),
        duration_minutes: Number(duration),
        timezone: "America/Sao_Paulo",
        meet_url: meetUrl.trim() || selected?.meet_url || null,
      });
      if (saveError) throw saveError;

      setSessionDate("");
      setSessionTime("");
      setMeetUrl("");
      invalidateCachedQueries("home:dashboard:");
      await refetch();
    } catch (cause) {
      setMutationError(describeSupabaseError("Agendamento da aula", cause));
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
                </article>
              ))}
            </div>}
        </section>
      </div>
    </section>
  );
}
