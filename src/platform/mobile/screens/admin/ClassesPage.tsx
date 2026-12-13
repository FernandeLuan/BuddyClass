import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useState, type FormEvent } from "react";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";

type ClassRow = { id: string; name: string; description: string | null; status: string; meet_url: string | null };

export function ClassesPage() {
  const { data, isLoading: loading, error: queryError, refetch } = useCachedQuery<ClassRow[]>(
    "classes:list",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const { data: rows, error } = await supabase
        .from("classes")
        .select("id,name,description,status,meet_url")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (rows ?? []) as ClassRow[];
    },
    60_000,
  );

  const classes = data ?? [];
  const [saving, setSaving] = useState(false);
  const { notify } = useFeedback();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [meetUrl, setMeetUrl] = useState("");
  const [status, setStatus] = useState("planned");
  const loadError = queryError
    ? describeSupabaseError("Carregamento das turmas", queryError)
    : "";

  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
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
      invalidateCachedQueries("agenda:overview");
      invalidateCachedQueries("home:dashboard:");
      await refetch();
      notify("Turma criada.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Criação da turma", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="feature-page">
      <PageTitle title="Turmas" count={classes.length} countLabel="turmas" />
      <div className="classes-layout">
        <form className="feature-panel form-panel" onSubmit={createClass}>
          <div className="form-panel__heading">
            <span className="form-panel__icon"><i className="fa-solid fa-chalkboard-user" /></span>
            <div><h2>Nova turma</h2></div>
          </div>
          <FormField label="Nome da turma" htmlFor="class-name">
            <input id="class-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required placeholder="Ex.: Inglês iniciante - noite" />
          </FormField>
          <FormField label="Descrição" htmlFor="class-description" optional>
            <textarea id="class-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder="Objetivo ou observações" />
          </FormField>
          <FormField label="Link do Google Meet" htmlFor="class-meet" optional>
            <input id="class-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
          </FormField>
          <FormField label="Situação" htmlFor="class-status">
            <select id="class-status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="planned">Planejada</option><option value="active">Ativa</option><option value="paused">Pausada</option><option value="ended">Encerrada</option>
            </select>
          </FormField>
          {loadError && classes.length > 0 ? <p className="inline-error" role="alert">A atualização falhou; mostrando as turmas salvas anteriormente. {loadError}</p> : null}
          {loadError && classes.length === 0 ? <p className="inline-error" role="alert">{loadError}</p> : null}
          <Button type="submit" isLoading={saving} loadingLabel="Salvando...">Criar turma</Button>
        </form>

        <section className="feature-panel">
          <div className="panel-heading"><div><span className="section-heading__eyebrow">SUAS TURMAS</span><h2>Turmas cadastradas</h2></div><span className="page-count">{classes.length}</span></div>
          {loading ? <ListSkeleton rows={4} /> :
            !data && queryError ? <p className="inline-error" role="alert">{loadError}</p> :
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
