import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";

type ClassOption = { id: string; name: string; meet_url: string | null };
type ClassSession = { id: string; class_id: string; starts_at: string; duration_minutes: number; meet_url: string | null; status: string };

export function AgendaPage() {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [classId, setClassId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [duration, setDuration] = useState("60");
  const [meetUrl, setMeetUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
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
      const nextClasses = (classResult.data ?? []) as ClassOption[];
      setClasses(nextClasses);
      setSessions((sessionResult.data ?? []) as ClassSession[]);
      if (!classId && nextClasses[0]) setClassId(nextClasses[0].id);
    } catch {
      setError("Não foi possível carregar a agenda. Verifique sua conexão e as permissões da conta.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !classId || !startsAt) return;
    setSaving(true);
    setError("");
    try {
      const selected = classes.find((item) => item.id === classId);
      const { error: saveError } = await supabase.from("class_sessions").insert({
        class_id: classId,
        starts_at: new Date(startsAt).toISOString(),
        duration_minutes: Number(duration),
        timezone: "America/Sao_Paulo",
        meet_url: meetUrl.trim() || selected?.meet_url || null,
      });
      if (saveError) throw saveError;
      setStartsAt("");
      setMeetUrl("");
      await load();
    } catch {
      setError("Não foi possível agendar. Confira se sua conta tem permissão de administrador e se a turma está cadastrada.");
    } finally {
      setSaving(false);
    }
  }

  const className = (id: string) => classes.find((item) => item.id === id)?.name ?? "Turma";

  return (
    <section className="feature-page">
      <div className="page-heading"><div><span className="section-heading__eyebrow">PLANEJAMENTO</span><h1>Agenda</h1><p>Agende encontros e organize os links do Meet.</p></div></div>
      <div className="agenda-layout">
        <form className="feature-panel form-panel" onSubmit={createSession}>
          <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-calendar-plus" /></span><div><h2>Novo encontro</h2><p>Adicione uma aula à agenda da turma.</p></div></div>
          <label htmlFor="session-class">Turma</label>
          <select id="session-class" value={classId} onChange={(event) => setClassId(event.target.value)} required>
            <option value="">Selecione uma turma</option>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <label htmlFor="session-date">Data e horário</label>
          <input id="session-date" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required />
          <label htmlFor="session-duration">Duração</label>
          <select id="session-duration" value={duration} onChange={(event) => setDuration(event.target.value)}>
            <option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option>
            <option value="90">1h30</option><option value="120">2 horas</option>
          </select>
          <label htmlFor="session-meet">Link do Meet (opcional)</label>
          <input id="session-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
          {error ? <p className="inline-error" role="alert">{error}</p> : null}
          <Button type="submit" isLoading={saving} loadingLabel="Agendando..." disabled={!classes.length}>Agendar aula</Button>
        </form>

        <section className="feature-panel agenda-list-panel">
          <div className="panel-heading"><div><span className="section-heading__eyebrow">CALENDÁRIO</span><h2>Próximos encontros</h2></div><span className="page-count">{sessions.length}</span></div>
          {loading ? <ListSkeleton rows={4} /> :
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
