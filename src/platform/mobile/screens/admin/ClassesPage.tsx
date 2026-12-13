import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";

type ClassRow = { id: string; name: string; description: string | null; status: string; meet_url: string | null };

export function ClassesPage() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [meetUrl, setMeetUrl] = useState("");
  const [status, setStatus] = useState("planned");

  async function load() {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data, error: loadError } = await supabase
        .from("classes")
        .select("id,name,description,status,meet_url")
        .order("created_at", { ascending: false });
      if (loadError) throw loadError;
      setClasses((data ?? []) as ClassRow[]);
    } catch (cause) {
      setError(describeSupabaseError("Carregamento das turmas", cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setError("");
    try {
      const { error: saveError } = await supabase.from("classes").insert({
        name: name.trim(),
        description: description.trim() || null,
        meet_url: meetUrl.trim() || null,
        status,
      });
      if (saveError) throw saveError;
      setName("");
      setDescription("");
      setMeetUrl("");
      setStatus("planned");
      await load();
    } catch (cause) {
      setError(describeSupabaseError("Criação da turma", cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="feature-page">
      <div className="page-heading"><div><span className="section-heading__eyebrow">ORGANIZAÇÃO</span><h1>Turmas</h1><p>Organize grupos, links de aula e situação.</p></div><span className="page-count">{classes.length}</span></div>
      <div className="classes-layout">
        <form className="feature-panel form-panel" onSubmit={createClass}>
          <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-chalkboard-user" /></span><div><h2>Nova turma</h2><p>Cadastre um grupo para organizar suas aulas.</p></div></div>
          <label htmlFor="class-name">Nome da turma</label>
          <input id="class-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required placeholder="Ex.: Inglês iniciante - noite" />
          <label htmlFor="class-description">Descrição (opcional)</label>
          <textarea id="class-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder="Objetivo ou observações" />
          <label htmlFor="class-meet">Link do Google Meet (opcional)</label>
          <input id="class-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
          <label htmlFor="class-status">Situação</label>
          <select id="class-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="planned">Planejada</option><option value="active">Ativa</option><option value="paused">Pausada</option><option value="ended">Encerrada</option>
          </select>
          {error ? <p className="inline-error" role="alert">{error}</p> : null}
          <Button type="submit" isLoading={saving} loadingLabel="Salvando...">Criar turma</Button>
        </form>

        <section className="feature-panel">
          <div className="panel-heading"><div><span className="section-heading__eyebrow">SUAS TURMAS</span><h2>Turmas cadastradas</h2></div><span className="page-count">{classes.length}</span></div>
          {loading ? <ListSkeleton rows={4} /> :
            classes.length === 0 ? <EmptyState icon="fa-chalkboard-user" title="Nenhuma turma criada" description="Crie a primeira turma usando o formulário ao lado." /> :
            <div className="class-list">
              {classes.map((item) => (
                <article className="class-row" key={item.id}>
                  <span className="class-row__icon"><i className="fa-solid fa-chalkboard-user" /></span>
                  <span className="class-row__copy"><strong>{item.name}</strong><small>{item.description || "Sem descrição"}{item.meet_url ? " · Link do Meet configurado" : ""}</small></span>
                  <span className="status-pill">{item.status === "active" ? "Ativa" : item.status === "paused" ? "Pausada" : item.status === "ended" ? "Encerrada" : "Planejada"}</span>
                </article>
              ))}
            </div>}
        </section>
      </div>
    </section>
  );
}
