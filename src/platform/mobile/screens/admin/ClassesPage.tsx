import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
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
type ModuleRow = { id: string; title: string; position: number; course_id: string; archived_at: string | null };
type CourseRow = { id: string; name: string; language_code: string };
type ClassCatalog = { classes: ClassRow[]; courses: CourseRow[]; modules: ModuleRow[] };
type EnrollmentRow = { student_id: string; status: string; enrolled_at: string };
type AvailableStudent = { profile_id: string; full_name: string };
type ClassDetail = {
  students: { student_id: string; full_name: string; status: string; enrolled_at: string }[];
  availableStudents: AvailableStudent[];
  modules: { module_id: string; position: number }[];
};

function enrollmentLabel(status: string) {
  if (status === "active") return "Ativo";
  if (status === "completed") return "Concluído";
  if (status === "withdrawn") return "Desistente";
  return "Inativo";
}

export function ClassesPage() {
  const { data, isLoading: loading, error: queryError, refetch } = useCachedQuery<ClassCatalog>(
    "classes:list",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const [classesQuery, coursesQuery, modulesQuery] = await Promise.all([
        supabase.from("classes").select("id,name,description,status,meet_url").order("created_at", { ascending: false }),
        supabase.from("courses").select("id,name,language_code").order("name"),
        supabase.from("modules").select("id,title,position,course_id,archived_at").order("course_id").order("position"),
      ]);
      if (classesQuery.error) throw classesQuery.error;
      if (coursesQuery.error) throw coursesQuery.error;
      if (modulesQuery.error) throw modulesQuery.error;
      return {
        classes: (classesQuery.data ?? []) as ClassRow[],
        courses: (coursesQuery.data ?? []) as CourseRow[],
        modules: (modulesQuery.data ?? []) as ModuleRow[],
      };
    },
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
  const [selectedClass, setSelectedClass] = useState<ClassRow | null>(null);
  const { notify, confirm } = useFeedback();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [meetUrl, setMeetUrl] = useState("");
  const [status, setStatus] = useState("planned");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "planned" | "paused" | "ended">("all");
  const [draftStatusFilter, setDraftStatusFilter] = useState<typeof statusFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);

  const selectedClassId = selectedClass?.id ?? null;
  const {
    data: detail,
    isLoading: detailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useCachedQuery<ClassDetail>(
    "classes:detail:" + (selectedClassId ?? "none"),
    async () => {
      if (!supabase || !selectedClassId) return { students: [], availableStudents: [], modules: [] };
      const [enrollmentsQuery, modulesQuery, activeStudentsQuery] = await Promise.all([
        supabase.from("enrollments")
          .select("student_id,status,enrolled_at")
          .eq("class_id", selectedClassId)
          .order("enrolled_at", { ascending: false }),
        supabase.from("class_modules")
          .select("module_id,position")
          .eq("class_id", selectedClassId)
          .order("position"),
        supabase.from("student_profiles")
          .select("profile_id,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,role)")
          .eq("account_status", "active")
          .eq("profile.role", "student")
          .order("entry_date", { ascending: false }),
      ]);
      if (enrollmentsQuery.error) throw enrollmentsQuery.error;
      if (modulesQuery.error) throw modulesQuery.error;
      if (activeStudentsQuery.error) throw activeStudentsQuery.error;
      const enrollments = (enrollmentsQuery.data ?? []) as EnrollmentRow[];
      const studentIds = [...new Set(enrollments.map((row) => row.student_id))];
      const profilesQuery = studentIds.length
        ? await supabase.from("profiles").select("id,full_name").in("id", studentIds)
        : { data: [], error: null };
      if (profilesQuery.error) throw profilesQuery.error;
      const names = new Map((profilesQuery.data ?? []).map((profile) => [profile.id, profile.full_name]));
      const activeEnrolledIds = new Set(enrollments.filter((row) => row.status === "active").map((row) => row.student_id));
      const availableStudents = (activeStudentsQuery.data ?? [])
        .filter((row) => !activeEnrolledIds.has(row.profile_id))
        .map((row) => {
          const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
          return { profile_id: row.profile_id, full_name: profile?.full_name ?? "Nome não informado" };
        }) as AvailableStudent[];
      return {
        students: enrollments.map((row) => ({
          ...row,
          full_name: names.get(row.student_id) ?? "Nome não localizado",
        })),
        availableStudents,
        modules: (modulesQuery.data ?? []) as ClassDetail["modules"],
      };
    },
    30_000,
  );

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

  const linkedModuleIds = useMemo(
    () => new Set((detail?.modules ?? []).map((item) => item.module_id)),
    [detail?.modules],
  );
  const availableModules = modules.filter((item) => !item.archived_at && !linkedModuleIds.has(item.id));
  const availableStudents = (detail?.availableStudents ?? []).filter((student) =>
    student.full_name.toLocaleLowerCase("pt-BR").includes(studentSearch.trim().toLocaleLowerCase("pt-BR")),
  );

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
      invalidateCachedQueries("classes:list");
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
                        <span className={"status-pill " + (student.status === "active" ? "status-pill--active" : "")}>{enrollmentLabel(student.status)}</span>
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
