import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { Modal } from "../../../../components/ui/Modal";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { getClassCatalog, getClassDetail, type ClassCatalog, type ClassRow, type ClassDetail } from "../../../../features/classes/data";
import { enrollmentStatusLabel } from "../../../../features/shared/domain";
import { PageTitle } from "../../../../components/ui/PageTitle";

type ClassesPageProps = { onBack: () => void };

function classStatusLabel(status:string){
  if(status==="active")return "Ativa";
  if(status==="paused")return "Pausada";
  if(status==="ended")return "Encerrada";
  return "Planejada";
}

export function ClassesPage({ onBack }: ClassesPageProps) {
  const { data, isLoading: loading, error: queryError, refetch } = useCachedQuery<ClassCatalog>(
    "classes:list",
    getClassCatalog,
    60_000,
  );

  const classes = data?.classes ?? [];
  const courses = data?.courses ?? [];
  const modules = data?.modules ?? [];
  const [saving, setSaving] = useState(false);
  const [linkingModules, setLinkingModules] = useState(false);
  const [unlinkingModuleId, setUnlinkingModuleId] = useState<string | null>(null);
  const [linkModulesOpen, setLinkModulesOpen] = useState(false);
  const [selectedModuleIds, setSelectedModuleIds] = useState<string[]>([]);
  const [linkingStudents, setLinkingStudents] = useState(false);
  const [addStudentsOpen, setAddStudentsOpen] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRow | null>(null);
  const [managedClassId, setManagedClassId] = useState("");
  const [selectedClass, setSelectedClass] = useState<ClassRow | null>(null);
  const { notify, confirm } = useFeedback();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [meetUrl, setMeetUrl] = useState("");
  const [status, setStatus] = useState("planned");
  const [search, setSearch] = useState("");

  const selectedClassId = selectedClass?.id ?? null;
  const {
    data: detail,
    isLoading: detailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useCachedQuery<ClassDetail>(
    "classes:detail:" + (selectedClassId ?? "none"),
    () => getClassDetail(selectedClassId),
    30_000,
  );

  const loadError = queryError
    ? describeSupabaseError("Carregamento das turmas", queryError)
    : "";
  const managedClass = classes.find((item) => item.id === managedClassId) ?? classes[0] ?? null;
  const visibleClasses = classes.filter((item) => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return !term || [item.name, item.description ?? ""].some((value) => value.toLocaleLowerCase("pt-BR").includes(term));
  });

  const linkedModuleIds = useMemo(
    () => new Set((detail?.modules ?? []).map((item) => item.module_id)),
    [detail?.modules],
  );
  const availableModules = modules.filter((item) => !item.archived_at && !linkedModuleIds.has(item.id));
  const availableStudents = (detail?.availableStudents ?? []).filter((student) =>
    student.full_name.toLocaleLowerCase("pt-BR").includes(studentSearch.trim().toLocaleLowerCase("pt-BR")),
  );

  function openCreateModal() {
    setEditingClass(null);
    setName("");
    setDescription("");
    setMeetUrl("");
    setStatus("planned");
    setCreateOpen(true);
  }

  function openEditClass(item: ClassRow) {
    setEditingClass(item);
    setName(item.name);
    setDescription(item.description ?? "");
    setMeetUrl(item.meet_url ?? "");
    setStatus(item.status);
    setCreateOpen(true);
  }

  function openClass(item: ClassRow) {
    setSelectedModuleIds([]);
    setLinkModulesOpen(false);
    setSelectedClass(item);
  }

  function handleClassKey(event: KeyboardEvent<HTMLElement>, item: ClassRow) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openClass(item);
    }
  }

  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || saving) return;
    setSaving(true);
    try {
      const values = {
        name: name.trim(),
        description: description.trim() || null,
        meet_url: meetUrl.trim() || null,
        status,
        updated_at: new Date().toISOString(),
      };
      const result = editingClass
        ? await supabase.from("classes").update(values).eq("id", editingClass.id)
        : await supabase.from("classes").insert(values);
      if (result.error) throw result.error;
      if (editingClass && selectedClass?.id === editingClass.id) {
        setSelectedClass({ ...editingClass, ...values });
      }
      setCreateOpen(false);
      setEditingClass(null);
      setName("");
      setDescription("");
      setMeetUrl("");
      setStatus("planned");
      invalidateCachedQueries("classes:list");
      invalidateCachedQueries("classes:select-options");
      invalidateCachedQueries("students:list");
      invalidateCachedQueries("admin:activities:builder");
      await refetch();
      notify(editingClass ? "Turma atualizada." : "Turma criada.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Criação da turma", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteClass(item: ClassRow) {
    if (!supabase || saving) return;
    const accepted = await confirm({
      title: "Excluir turma?",
      description: "A turma “" + item.name + "” será removida. Se houver matrículas, aulas, atividades ou histórico vinculados, o banco bloqueará a exclusão para preservar esses registros.",
      confirmLabel: "Excluir turma",
      tone: "warning",
      icon: "fa-trash",
    });
    if (!accepted) return;
    setSaving(true);
    try {
      const { error: deleteError } = await supabase.from("classes").delete().eq("id", item.id);
      if (deleteError) throw deleteError;
      if (selectedClass?.id === item.id) setSelectedClass(null);
      setManagedClassId("");
      invalidateCachedQueries("classes:list");
      invalidateCachedQueries("classes:select-options");
      invalidateCachedQueries("students:list");
      invalidateCachedQueries("admin:activities:builder");
      await refetch();
      notify("Turma excluída.", "success");
    } catch (cause) {
      const code = (cause as { code?: string } | null)?.code;
      if (code === "23503") {
        notify("Esta turma possui matrículas, aulas, atividades ou histórico vinculado. A exclusão foi bloqueada para preservar os registros.", "warning");
      } else {
        notify(describeSupabaseError("Exclusão da turma", cause), "error");
      }
    } finally {
      setSaving(false);
    }
  }

  function openAddStudents() {
    setSelectedStudentIds([]);
    setStudentSearch("");
    setAddStudentsOpen(true);
  }

  async function addStudentsToClass() {
    if (!supabase || !selectedClass || !selectedStudentIds.length || linkingStudents) return;
    setLinkingStudents(true);
    try {
      const rows = selectedStudentIds.map((studentId) => ({
        class_id: selectedClass.id,
        student_id: studentId,
        status: "active",
        ended_at: null,
      }));
      const { error: insertError } = await supabase.from("enrollments")
        .upsert(rows, { onConflict: "class_id,student_id" });
      if (insertError) throw insertError;
      setAddStudentsOpen(false);
      setSelectedStudentIds([]);
      invalidateCachedQueries("classes:detail:" + selectedClass.id);
      invalidateCachedQueries("students:list");
      invalidateCachedQueries("home:dashboard:");
      await refetchDetail();
      notify(selectedStudentIds.length === 1 ? "Aluno vinculado à turma." : selectedStudentIds.length + " alunos vinculados à turma.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Vínculo dos alunos", cause), "error");
    } finally {
      setLinkingStudents(false);
    }
  }

  function openLinkModules() {
    setSelectedModuleIds([]);
    setLinkModulesOpen(true);
  }

  function toggleModuleSelection(moduleId: string) {
    setSelectedModuleIds((current) => current.includes(moduleId)
      ? current.filter((id) => id !== moduleId)
      : [...current, moduleId]);
  }

  async function linkSelectedModules() {
    if (!supabase || !selectedClass || !selectedModuleIds.length || linkingModules) return;
    setLinkingModules(true);
    try {
      const nextPosition = Math.max(0, ...(detail?.modules ?? []).map((item) => item.position)) + 1;
      const selectedModules = availableModules
        .filter((module) => selectedModuleIds.includes(module.id))
        .sort((a, b) => a.course_id.localeCompare(b.course_id) || a.position - b.position);
      const rows = selectedModules.map((module, index) => ({
        class_id: selectedClass.id,
        module_id: module.id,
        position: nextPosition + index,
      }));
      const { error: insertError } = await supabase.from("class_modules")
        .upsert(rows, { onConflict: "class_id,module_id" });
      if (insertError) throw insertError;
      setLinkModulesOpen(false);
      setSelectedModuleIds([]);
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:detail:" + selectedClass.id);
      await refetchDetail();
      notify(selectedModules.length === 1 ? "Módulo vinculado à turma." : selectedModules.length + " módulos vinculados à turma.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Vínculo dos módulos", cause), "error");
    } finally {
      setLinkingModules(false);
    }
  }

  async function removeModuleFromClass(moduleId: string) {
    if (!supabase || !selectedClass || unlinkingModuleId) return;
    const module = modules.find((item) => item.id === moduleId);
    const isDefaultTitle = module ? /^m[oó]dulo\s+\d+$/i.test(module.title.trim()) : false;
    const moduleLabel = module
      ? (isDefaultTitle ? "Módulo " + String(module.position).padStart(2, "0") : module.title)
      : "este módulo";
    const accepted = await confirm({
      title: "Remover módulo da turma?",
      description: moduleLabel + " deixará de fazer parte de " + selectedClass.name + ". Rascunhos serão removidos. Se já houver atividades liberadas ou respostas de alunos, a remoção será bloqueada para preservar o histórico.",
      confirmLabel: "Remover módulo",
      tone: "warning",
      icon: "fa-link-slash",
    });
    if (!accepted) return;
    setUnlinkingModuleId(moduleId);
    try {
      const { error: unlinkError } = await supabase.rpc("unlink_class_module", {
        p_class_id: selectedClass.id,
        p_module_id: moduleId,
      });
      if (unlinkError) throw unlinkError;
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:detail:" + selectedClass.id);
      await refetchDetail();
      notify("Módulo removido da turma.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Remoção do módulo", cause), "error");
    } finally {
      setUnlinkingModuleId(null);
    }
  }

  const detailLoadError = detailError
    ? describeSupabaseError("Carregamento dos alunos da turma", detailError)
    : "";

  return (
    <section className="feature-page directory-page">
      <header className="activity-subpage-heading">
        <button type="button" className="activity-back-link" onClick={onBack}>
          <i className="fa-solid fa-arrow-left" aria-hidden="true"/> Voltar para Mais
        </button>
        <span className="section-heading__eyebrow">GESTÃO DE TURMAS</span>
        <PageTitle title="Turmas" />
        <p>Gerencie seus grupos, alunos e encontros de aula.</p>
      </header>
      <div className="student-toolbar classes-toolbar">
        <label className="directory-search">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar turma" aria-label="Buscar turmas por nome ou descrição" />
        </label>
        <details className="class-actions-menu">
          <summary aria-label="Abrir ações de turma" title="Ações de turma">
            <i className="fa-solid fa-plus" aria-hidden="true"/>
          </summary>
          <div className="class-actions-menu__panel" role="group" aria-label="Ações de turma">
            <FormField label="Turma existente" htmlFor="class-actions-target">
              <select id="class-actions-target" value={managedClass?.id ?? ""} onChange={(event) => setManagedClassId(event.target.value)}>
                <option value="">Selecione uma turma</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </FormField>
            <button type="button" className="class-actions-menu__action" onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              openCreateModal();
            }}>
              <i className="fa-solid fa-plus" aria-hidden="true"/><span>Adicionar turma</span>
            </button>
            <button type="button" className="class-actions-menu__action" disabled={!managedClass} onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              if (managedClass) openEditClass(managedClass);
            }}>
              <i className="fa-solid fa-pen" aria-hidden="true"/><span>Editar turma</span>
            </button>
            <button type="button" className="class-actions-menu__action class-actions-menu__action--danger" disabled={!managedClass || saving} onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              if (managedClass) void deleteClass(managedClass);
            }}>
              <i className="fa-solid fa-trash" aria-hidden="true"/><span>Excluir turma</span>
            </button>
          </div>
        </details>
      </div>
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
              icon={search ? "fa-filter-circle-xmark" : "fa-chalkboard-user"}
              title={search ? "Nenhum resultado" : "Nenhuma turma criada"}
              description={search ? "Ajuste a busca por nome ou descrição." : "Crie a primeira turma pelo botão de adicionar."}
            />
          ) : (
            <div className="class-directory-grid">
              {visibleClasses.map((item) => (
                <article
                  className="class-directory-card class-directory-card--interactive"
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={"Abrir turma " + item.name}
                  onClick={() => openClass(item)}
                  onKeyDown={(event) => handleClassKey(event, item)}
                >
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
                      <span className="class-directory-card__open-label">Ver alunos <i className="fa-solid fa-chevron-right" /></span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
      </section>

      {selectedClass ? (
        <Modal
          title={selectedClass.name}
          description={selectedClass.description || "Alunos matriculados e módulos desta turma."}
          eyebrow="DETALHES DA TURMA"
          icon="fa-chalkboard-user"
          className="class-detail-modal"
          onClose={() => setSelectedClass(null)}
        >
          <section className="class-status-panel">
            <div>
              <strong>Situação da turma</strong>
              <small>Altere o status sem precisar procurar o menu geral de ações.</small>
            </div>
            <div className="class-status-panel__actions">
              <span className={"status-pill status-pill--"+selectedClass.status}>{classStatusLabel(selectedClass.status)}</span>
              <Button type="button" variant="secondary" onClick={()=>{
                const current=selectedClass;
                setSelectedClass(null);
                openEditClass(current);
              }}>
                <i className="fa-solid fa-pen" aria-hidden="true"/> Alterar situação
              </Button>
            </div>
          </section>
          <div className="class-detail-sections">
            <section className="class-detail-section">
              <div className="class-detail-section__heading class-detail-section__heading--action">
                <div><strong>Alunos da turma</strong><small>{detail?.students.filter((student) => student.status === "active").length ?? 0} ativos · {detail?.students.length ?? 0} matrícula(s)</small></div>
                <Button type="button" variant="ghost" className="class-add-student-icon" onClick={openAddStudents} aria-label="Adicionar aluno" title="Adicionar aluno">
                  <i className="fa-solid fa-user-plus" aria-hidden="true"/>
                </Button>
              </div>
              {detailLoading ? <ListSkeleton rows={3} /> :
                detailLoadError ? <p className="inline-error" role="alert">{detailLoadError}</p> :
                !detail?.students.length ? (
                  <EmptyState icon="fa-users" title="Nenhum aluno matriculado" description="Use Adicionar aluno para escolher entre os cadastros ativos." />
                ) : (
                  <div className="class-roster-list">
                    {detail.students.map((student) => (
                      <div className="class-roster-row" key={student.student_id}>
                        <span className="class-roster-row__avatar">{student.full_name.slice(0, 1).toUpperCase()}</span>
                        <strong>{student.full_name}</strong>
                        <span className={"status-pill " + (student.status === "active" ? "status-pill--active" : "")}>{enrollmentStatusLabel(student.status)}</span>
                      </div>
                    ))}
                  </div>
                )}
            </section>

            <section className="class-detail-section">
              <div className="class-detail-section__heading class-detail-section__heading--action">
                <div><strong>Módulos vinculados</strong><small>Escolha os módulos do curso que esta turma vai trabalhar.</small></div>
                <Button
                  type="button"
                  variant="ghost"
                  className="class-add-student-icon"
                  onClick={openLinkModules}
                  disabled={!availableModules.length}
                  aria-label="Vincular módulos"
                  title="Vincular módulos"
                >
                  <i className="fa-solid fa-link" aria-hidden="true"/>
                </Button>
              </div>
              {detail?.modules.length ? (
                <div className="class-module-list">
                  {detail.modules.map((linked) => {
                    const module = modules.find((item) => item.id === linked.module_id);
                    const course = module ? courses.find((item) => item.id === module.course_id) : undefined;
                    const defaultTitle = module ? /^m[oó]dulo\s+\d+$/i.test(module.title.trim()) : false;
                    return <span className="class-module-chip" key={linked.module_id}>
                      <strong>{module ? String(module.position).padStart(2,"0") : "—"}</strong>
                      <span className="class-module-chip__details">
                        <span>{module ? (defaultTitle ? "Módulo" : module.title) : "Não localizado"}</span>
                        {course ? <small>{course.name}{module?.archived_at ? " · Arquivado" : ""}</small> : module?.archived_at ? <small>Arquivado</small> : null}
                      </span>
                      <button
                        type="button"
                        className="class-module-chip__remove"
                        onClick={() => void removeModuleFromClass(linked.module_id)}
                        disabled={unlinkingModuleId !== null}
                        aria-label={"Remover " + (module ? (defaultTitle ? "Módulo " + String(module.position).padStart(2,"0") : module.title) : "módulo") + " da turma"}
                        title="Remover módulo da turma"
                      >
                        {unlinkingModuleId === linked.module_id
                          ? <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"/>
                          : <i className="fa-solid fa-xmark" aria-hidden="true"/>}
                      </button>
                    </span>;
                  })}
                </div>
              ) : <p className="class-detail-empty">Nenhum módulo vinculado a esta turma.</p>}
              {!availableModules.length ? (
                <p className="class-detail-empty">Todos os módulos cadastrados já estão vinculados. Você pode adicionar novos módulos na área Atividades.</p>
              ) : null}
            </section>
          </div>
          <div className="class-detail-footer">
            <Button type="button" variant="secondary" onClick={() => setSelectedClass(null)}>Fechar</Button>
          </div>
        </Modal>
      ) : null}

      {linkModulesOpen && selectedClass ? (
        <Modal
          title="Vincular módulos"
          description={"Escolha um ou vários módulos já cadastrados para " + selectedClass.name + ". Você pode acrescentar novos módulos depois, sem criar outro curso."}
          eyebrow="CONTEÚDO DA TURMA"
          icon="fa-layer-group"
          className="class-modules-modal"
          onClose={() => { if (!linkingModules) setLinkModulesOpen(false); }}
          closeOnBackdrop={!linkingModules}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setLinkModulesOpen(false)} disabled={linkingModules}>Cancelar</Button>
              <Button type="button" onClick={() => void linkSelectedModules()} isLoading={linkingModules} loadingLabel="Vinculando..." disabled={!selectedModuleIds.length}>
                Vincular {selectedModuleIds.length ? selectedModuleIds.length + " módulo(s)" : "módulos"}
              </Button>
            </>
          }
        >
          <div className="class-module-picker">
            <p className="class-module-picker__hint">Os módulos são organizados por curso. Selecione todos os que esta turma deve receber agora.</p>
            {courses.map((course) => {
              const courseModules = availableModules
                .filter((module) => module.course_id === course.id)
                .sort((a, b) => a.position - b.position);
              if (!courseModules.length) return null;
              return (
                <section className="class-module-picker__course" key={course.id}>
                  <div className="class-module-picker__course-heading">
                    <span className="class-module-picker__course-icon"><i className="fa-solid fa-book-open" aria-hidden="true"/></span>
                    <span><strong>{course.name}</strong><small>{courseModules.length} módulo(s) disponível(is)</small></span>
                  </div>
                  <div className="class-module-picker__options">
                    {courseModules.map((module) => {
                      const topic = /^m[oó]dulo\s+\d+$/i.test(module.title.trim()) ? "" : module.title;
                      return (
                        <label className="class-module-picker__option" key={module.id}>
                          <input type="checkbox" checked={selectedModuleIds.includes(module.id)} onChange={() => toggleModuleSelection(module.id)}/>
                          <span className="class-module-picker__number">{String(module.position).padStart(2,"0")}</span>
                          <span className="class-module-picker__label"><strong>{topic || "Módulo"}</strong><small>{course.name}</small></span>
                        </label>
                      );
                    })}
                  </div>
                </section>
              );
            })}
            {!availableModules.length ? (
              <EmptyState icon="fa-layer-group" title="Nenhum módulo disponível" description="Cadastre os módulos em Atividades antes de vinculá-los a uma turma."/>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {addStudentsOpen && selectedClass ? (
        <Modal
          title="Adicionar alunos"
          description={"Selecione os alunos ativos que devem participar de " + selectedClass.name + "."}
          eyebrow="TURMAS"
          icon="fa-user-plus"
          className="class-students-modal"
          onClose={() => { if (!linkingStudents) setAddStudentsOpen(false); }}
          closeOnBackdrop={!linkingStudents}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setAddStudentsOpen(false)} disabled={linkingStudents}>Cancelar</Button>
              <Button type="button" onClick={() => void addStudentsToClass()} isLoading={linkingStudents} loadingLabel="Vinculando..." disabled={!selectedStudentIds.length}>
                Vincular {selectedStudentIds.length ? "(" + selectedStudentIds.length + ")" : "alunos"}
              </Button>
            </>
          }
        >
          <div className="class-student-picker">
            <label className="directory-search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true"/>
              <input type="search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Buscar aluno pelo nome" aria-label="Buscar aluno ativo"/>
            </label>
            {detailLoading ? <ListSkeleton rows={3}/> :
              detailLoadError ? <p className="inline-error" role="alert">{detailLoadError}</p> :
              availableStudents.length ? (
                <div className="class-student-picker__list">
                  {availableStudents.map((student) => (
                    <label className="class-student-option" key={student.profile_id}>
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(student.profile_id)}
                        onChange={(event) => setSelectedStudentIds((current) =>
                          event.target.checked
                            ? [...current, student.profile_id]
                            : current.filter((id) => id !== student.profile_id)
                        )}
                      />
                      <span className="class-student-option__avatar">{student.full_name.slice(0,1).toLocaleUpperCase("pt-BR")}</span>
                      <span className="class-student-option__name">{student.full_name}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <EmptyState icon="fa-users" title="Nenhum aluno disponível" description="Todos os alunos ativos já estão vinculados a esta turma ou ainda não há cadastros ativos."/>
              )
            }
          </div>
        </Modal>
      ) : null}

      {createOpen ? (
        <Modal
          title={editingClass ? "Editar turma" : "Nova turma"}
          description={editingClass ? "Atualize o nome, a descrição, o link e a situação da turma." : "Organize os alunos e encontros em um mesmo grupo."}
          eyebrow="TURMAS"
          icon="fa-chalkboard-user"
          className="directory-create-modal"
          onClose={() => { if (!saving) setCreateOpen(false); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancelar</Button>
              <Button type="submit" form="create-class-form" isLoading={saving} loadingLabel="Salvando...">{editingClass ? "Salvar alterações" : "Criar turma"}</Button>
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
