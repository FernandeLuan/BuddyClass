import { useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { Modal } from "../../../../components/ui/Modal";
import { FilterModal } from "../../../../components/ui/FilterModal";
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
  const [createOpen, setCreateOpen] = useState(false);
  const { notify } = useFeedback();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [meetUrl, setMeetUrl] = useState("");
  const [status, setStatus] = useState("planned");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "planned" | "paused" | "ended">("all");
  const [draftStatusFilter, setDraftStatusFilter] = useState<typeof statusFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const loadError = queryError
    ? describeSupabaseError("Carregamento das turmas", queryError)
    : "";
  const activeCount = classes.filter((item) => item.status === "active").length;
  const plannedCount = classes.filter((item) => item.status === "planned").length;
  const pausedCount = classes.filter((item) => item.status === "paused").length;
  const endedCount = classes.filter((item) => item.status === "ended").length;
  const visibleClasses = classes.filter((item) => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    const matchesSearch = !term || [item.name, item.description ?? ""].some((value) => value.toLocaleLowerCase("pt-BR").includes(term));
    return matchesSearch && (statusFilter === "all" || item.status === statusFilter);
  });
  const filterOptions = [
    { value: "all", label: "Todas as situações", count: classes.length },
    { value: "active", label: "Ativas", count: activeCount },
    { value: "planned", label: "Planejadas", count: plannedCount },
    { value: "paused", label: "Pausadas", count: pausedCount },
    { value: "ended", label: "Encerradas", count: endedCount },
  ] as const;

  function openFilters() {
    setDraftStatusFilter(statusFilter);
    setFilterOpen(true);
  }

  function openCreateModal() {
    setName("");
    setDescription("");
    setMeetUrl("");
    setStatus("planned");
    setCreateOpen(true);
  }

  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || saving) return;
    setSaving(true);
    try {
      const { error: saveError } = await supabase.from("classes").insert({
        name: name.trim(),
        description: description.trim() || null,
        meet_url: meetUrl.trim() || null,
        status,
      });
      if (saveError) throw saveError;
      setCreateOpen(false);
      setName("");
      setDescription("");
      setMeetUrl("");
      setStatus("planned");
      invalidateCachedQueries("classes:select-options");
      invalidateCachedQueries("students:list");
      invalidateCachedQueries("admin:activities:builder");
      await refetch();
      notify("Turma criada.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Criação da turma", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="feature-page directory-page">
      <div className="overview-stat-grid overview-stat-grid--3" aria-label="Resumo das turmas">
        <article className="overview-stat overview-stat--blue">
          <span className="overview-stat__icon"><i className="fa-solid fa-chalkboard-user" /></span>
          <span className="overview-stat__copy"><strong>{activeCount}</strong><small>Ativas</small></span>
          <span className="overview-stat__track"><i style={{ width: classes.length ? `${activeCount / classes.length * 100}%` : "0%" }} /></span>
        </article>
        <article className="overview-stat overview-stat--amber">
          <span className="overview-stat__icon"><i className="fa-solid fa-calendar-plus" /></span>
          <span className="overview-stat__copy"><strong>{plannedCount}</strong><small>Planejadas</small></span>
          <span className="overview-stat__track"><i style={{ width: classes.length ? `${plannedCount / classes.length * 100}%` : "0%" }} /></span>
        </article>
        <article className="overview-stat overview-stat--slate">
          <span className="overview-stat__icon"><i className="fa-solid fa-pause-circle" /></span>
          <span className="overview-stat__copy"><strong>{pausedCount + endedCount}</strong><small>Pausadas / encerradas</small></span>
          <span className="overview-stat__track"><i style={{ width: classes.length ? `${(pausedCount + endedCount) / classes.length * 100}%` : "0%" }} /></span>
        </article>
      </div>

      <div className="student-toolbar">
        <label className="directory-search">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar turma" aria-label="Buscar turmas por nome ou descrição" />
        </label>
        <button
          type="button"
          className={filterOpen || statusFilter !== "all" ? "student-toolbar__icon-button is-active" : "student-toolbar__icon-button"}
          aria-label="Filtrar turmas"
          aria-expanded={filterOpen}
          onClick={openFilters}
        >
          <i className="fa-solid fa-sliders" aria-hidden="true" />
          {statusFilter !== "all" ? <span className="student-toolbar__filter-indicator" /> : null}
        </button>
        <button type="button" className="student-toolbar__add" onClick={openCreateModal} aria-label="Adicionar turma">
          <i className="fa-solid fa-plus" aria-hidden="true" />
        </button>
      </div>
      {filterOpen ? (
        <FilterModal
          description="Escolha quais turmas deseja visualizar."
          onClose={() => setFilterOpen(false)}
          onClear={() => setDraftStatusFilter("all")}
          onApply={() => { setStatusFilter(draftStatusFilter); setFilterOpen(false); }}
        >
          <FormField label="Situação" htmlFor="classes-status-filter">
            <select id="classes-status-filter" value={draftStatusFilter} onChange={(event) => setDraftStatusFilter(event.target.value as typeof draftStatusFilter)}>
              {filterOptions.map((option) => <option key={option.value} value={option.value}>{option.label} ({option.count})</option>)}
            </select>
          </FormField>
        </FilterModal>
      ) : null}
      {loadError ? <p className="inline-error" role="alert">{loadError}</p> : null}
      <section className="feature-panel directory-list-panel class-directory-panel" aria-label="Turmas">
        <div className="directory-list-heading">
          <div><strong>Todas as turmas</strong><small>{visibleClasses.length} de {classes.length} turma(s)</small></div>
          <span className="page-count">{visibleClasses.length}</span>
        </div>
        {loading ? <ListSkeleton rows={4} /> :
          !data && queryError ? <p className="inline-error">{loadError}</p> :
          visibleClasses.length === 0 ? (
            <EmptyState
              icon={search || statusFilter !== "all" ? "fa-filter-circle-xmark" : "fa-chalkboard-user"}
              title={search || statusFilter !== "all" ? "Nenhum resultado" : "Nenhuma turma criada"}
              description={search || statusFilter !== "all" ? "Ajuste a busca ou selecione outra situação no filtro." : "Crie a primeira turma pelo botão de adicionar."}
            />
          ) : (
            <div className="class-directory-grid">
              {visibleClasses.map((item) => (
              <article className="class-directory-card" key={item.id}>
                <div className={`class-directory-card__icon class-directory-card__icon--${item.status}`}>
                  <i className="fa-solid fa-chalkboard-user" />
                </div>
                <div className="class-directory-card__body">
                  <div className="class-directory-card__top">
                    <strong>{item.name}</strong>
                    <span className={`status-pill status-pill--${item.status}`}>
                      {item.status === "active" ? "Ativa" : item.status === "paused" ? "Pausada" : item.status === "ended" ? "Encerrada" : "Planejada"}
                    </span>
                  </div>
                  <p>{item.description || "Sem descrição adicional."}</p>
                  <div className="class-directory-card__meta">
                    <span><i className="fa-solid fa-video" /> {item.meet_url ? "Meet configurado" : "Sem link de Meet"}</span>
                  </div>
                </div>
              </article>
            ))}
            </div>
          )}
      </section>

      {createOpen ? (
        <Modal
          title="Nova turma"
          description="Organize os alunos e encontros em um mesmo grupo."
          eyebrow="TURMAS"
          icon="fa-chalkboard-user"
          className="directory-create-modal"
          onClose={() => { if (!saving) setCreateOpen(false); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancelar</Button>
              <Button type="submit" form="create-class-form" isLoading={saving} loadingLabel="Salvando...">Criar turma</Button>
            </>
          }
        >
          <form id="create-class-form" className="modal-form" onSubmit={createClass}>
            <FormField label="Nome da turma" htmlFor="class-name">
              <input id="class-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required placeholder="Ex.: Inglês iniciante — noite" />
            </FormField>
            <FormField label="Descrição" htmlFor="class-description" optional>
              <textarea id="class-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder="Objetivo ou observações" />
            </FormField>
            <FormField label="Link do Google Meet" htmlFor="class-meet" optional>
              <input id="class-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..." />
            </FormField>
            <FormField label="Situação" htmlFor="class-status">
              <select id="class-status" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="planned">Planejada</option>
                <option value="active">Ativa</option>
                <option value="paused">Pausada</option>
                <option value="ended">Encerrada</option>
              </select>
            </FormField>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
