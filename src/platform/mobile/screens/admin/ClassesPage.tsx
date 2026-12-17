import { useMemo, useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { Modal } from "../../../../components/ui/Modal";
import { FormModal } from "../../../../components/ui/FormModal";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { cancelClassRecurrence, createClassWeeklySchedule, enrollStudentsInClass, removeStudentFromClass, getClassCatalog, getClassDetail, linkModulesToClass, removeClassRecord, saveClassRecord, unlinkClassModule, updateClassRecurrence, type ClassCatalog, type ClassRow, type ClassDetail, type ClassRecurrenceRow } from "../../../../features/classes/data";
import { enrollmentStatusLabel } from "../../../../features/shared/domain";
import { useLanguage } from "../../../../i18n/LanguageProvider";
import { PageTitle } from "../../../../components/ui/PageTitle";

type ClassesPageProps = { onBack: () => void };

function classStatusLabel(status:string){
  if(status==="active")return "Ativa";
  if(status==="paused")return "Pausada";
  if(status==="ended")return "Encerrada";
  return "Planejada";
}

const CLASS_WEEKDAYS = [
  { value: 1, label: "Segunda", short: "S" },
  { value: 2, label: "Terça", short: "T" },
  { value: 3, label: "Quarta", short: "Q" },
  { value: 4, label: "Quinta", short: "Q" },
  { value: 5, label: "Sexta", short: "S" },
  { value: 6, label: "Sábado", short: "S" },
  { value: 0, label: "Domingo", short: "D" },
] as const;

function dateInputValue(date:Date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}

function formatClassDate(value:string){
  return new Date(value+"T12:00:00").toLocaleDateString("pt-BR");
}

function classWeekdayLabel(value:number){
  return CLASS_WEEKDAYS.find((day)=>day.value===value)?.label??"Dia não identificado";
}

export function ClassesPage({ onBack }: ClassesPageProps) {
  const { t } = useLanguage();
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
  const [removingStudentId, setRemovingStudentId] = useState<string | null>(null);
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
  const [auxiliaryContentTitle, setAuxiliaryContentTitle] = useState("");
  const [auxiliaryContentUrl, setAuxiliaryContentUrl] = useState("");
  const [status, setStatus] = useState("planned");
  const [search, setSearch] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingRecurrence, setEditingRecurrence] = useState<ClassRecurrenceRow | null>(null);
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [scheduleStartDate, setScheduleStartDate] = useState(()=>dateInputValue(new Date()));
  const [scheduleEndDate, setScheduleEndDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [scheduleDuration, setScheduleDuration] = useState("60");
  const [scheduleMeetUrl, setScheduleMeetUrl] = useState("");
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [cancellingRecurrenceId, setCancellingRecurrenceId] = useState<string|null>(null);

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
    setAuxiliaryContentTitle("");
    setAuxiliaryContentUrl("");
    setStatus("planned");
    setCreateOpen(true);
  }

  function openEditClass(item: ClassRow) {
    setEditingClass(item);
    setName(item.name);
    setDescription(item.description ?? "");
    setMeetUrl(item.meet_url ?? "");
    setAuxiliaryContentTitle(item.auxiliary_content_title ?? "");
    setAuxiliaryContentUrl(item.auxiliary_content_url ?? "");
    setStatus(item.status);
    setCreateOpen(true);
  }

  function openClass(item: ClassRow) {
    setSelectedModuleIds([]);
    setLinkModulesOpen(false);
    setSelectedClass(item);
  }

  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const values = {
        name: name.trim(),
        description: description.trim() || null,
        meet_url: meetUrl.trim() || null,
        auxiliary_content_title: auxiliaryContentTitle.trim() || null,
        auxiliary_content_url: auxiliaryContentUrl.trim() || null,
        status,
        updated_at: new Date().toISOString(),
      };
      await saveClassRecord(values, editingClass?.id);
      if (editingClass && selectedClass?.id === editingClass.id) {
        setSelectedClass({ ...editingClass, ...values });
      }
      setCreateOpen(false);
      setEditingClass(null);
      setName("");
      setDescription("");
      setMeetUrl("");
      setAuxiliaryContentTitle("");
      setAuxiliaryContentUrl("");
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

  function openScheduleModal(){
    if(!selectedClass)return;
    setEditingRecurrence(null);
    setScheduleDays([]);
    setScheduleStartDate(dateInputValue(new Date()));
    setScheduleEndDate("");
    setScheduleTime("");
    setScheduleDuration("60");
    setScheduleMeetUrl(selectedClass.meet_url??"");
    setScheduleOpen(true);
  }

  function openEditScheduleModal(rule:ClassRecurrenceRow){
    setEditingRecurrence(rule);
    setScheduleDays([rule.weekday]);
    setScheduleTime(rule.local_time.slice(0,5));
    setScheduleDuration(String(rule.duration_minutes));
    setScheduleMeetUrl(rule.meet_url??"");
    setScheduleOpen(true);
  }

  function toggleScheduleDay(day:number){
    setScheduleDays((current)=>current.includes(day)
      ? current.filter((value)=>value!==day)
      : [...current,day]);
  }

  async function submitClassSchedule(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!selectedClass||!scheduleTime||savingSchedule)return;
    if(!editingRecurrence&&(!scheduleDays.length||!scheduleStartDate||!scheduleEndDate))return;
    setSavingSchedule(true);
    try{
      if(editingRecurrence){
        const updatedSessions=await updateClassRecurrence(
          editingRecurrence.id,
          scheduleTime,
          Number(scheduleDuration),
          scheduleMeetUrl.trim()||null,
        );
        notify(
          "Horário atualizado. "+updatedSessions+" encontro(s) futuro(s) foram ajustados; encontros passados e concluídos foram preservados.",
          "success",
        );
      }else{
        const result=await createClassWeeklySchedule({
          classId:selectedClass.id,
          weekdays:scheduleDays,
          time:scheduleTime,
          durationMinutes:Number(scheduleDuration),
          startsOn:scheduleStartDate,
          endsOn:scheduleEndDate,
          meetUrl:scheduleMeetUrl.trim()||selectedClass.meet_url||null,
        });
        notify(
          result.rules_created+" dia(s) configurado(s), com "+result.sessions_created+" encontros adicionados à agenda.",
          "success",
        );
      }
      setScheduleOpen(false);
      setEditingRecurrence(null);
      invalidateCachedQueries("classes:detail:"+selectedClass.id);
      invalidateCachedQueries("calendar:month:");
      await refetchDetail();
    }catch(cause){
      notify(describeSupabaseError(editingRecurrence?"Edição do horário recorrente":"Configuração dos horários da turma",cause),"error");
    }finally{
      setSavingSchedule(false);
    }
  }

  async function removeClassSchedule(rule:ClassRecurrenceRow){
    if(!selectedClass||cancellingRecurrenceId)return;
    const accepted=await confirm({
      title:"Remover horário recorrente?",
      description:"O horário de "+t(classWeekdayLabel(rule.weekday))+" às "+rule.local_time.slice(0,5)+" será desativado. Os encontros futuros ainda não realizados desta recorrência serão cancelados; os encontros concluídos e o histórico serão preservados.",
      confirmLabel:"Remover horário",
      tone:"warning",
      icon:"fa-calendar-xmark",
    });
    if(!accepted)return;
    setCancellingRecurrenceId(rule.id);
    try{
      const canceled=await cancelClassRecurrence(rule.id);
      invalidateCachedQueries("classes:detail:"+selectedClass.id);
      invalidateCachedQueries("calendar:month:");
      await refetchDetail();
      notify("Horário removido. "+canceled+" encontro(s) futuro(s) cancelado(s).","success");
    }catch(cause){
      notify(describeSupabaseError("Remoção do horário",cause),"error");
    }finally{
      setCancellingRecurrenceId(null);
    }
  }

  async function deleteClass(item: ClassRow) {
    if (saving) return;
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
      await removeClassRecord(item.id);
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
    if (!selectedClass || !selectedStudentIds.length || linkingStudents) return;
    setLinkingStudents(true);
    try {
      await enrollStudentsInClass(selectedClass.id, selectedStudentIds);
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

  async function removeStudentFromSelectedClass(student: ClassDetail["students"][number]) {
    if (!selectedClass || student.status !== "active" || removingStudentId) return;
    const accepted = await confirm({
      title: "Remover aluno da turma?",
      description: student.full_name + " deixará de ter acesso aos conteúdos e encontros desta turma. O histórico de aulas, respostas e avaliações será preservado.",
      confirmLabel: "Remover aluno",
      tone: "warning",
      icon: "fa-user-minus",
    });
    if (!accepted) return;
    setRemovingStudentId(student.student_id);
    try {
      await removeStudentFromClass(selectedClass.id, student.student_id);
      invalidateCachedQueries("classes:detail:" + selectedClass.id);
      invalidateCachedQueries("home:dashboard:");
      invalidateCachedQueries("admin:activities:responses");
      await refetchDetail();
      notify("Aluno removido da turma. O histórico foi preservado.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Remoção do aluno da turma", cause), "error");
    } finally {
      setRemovingStudentId(null);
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
    if (!selectedClass || !selectedModuleIds.length || linkingModules) return;
    setLinkingModules(true);
    try {
      const nextPosition = Math.max(0, ...(detail?.modules ?? []).map((item) => item.position)) + 1;
      const selectedModules = availableModules
        .filter((module) => selectedModuleIds.includes(module.id))
        .sort((a, b) => a.course_id.localeCompare(b.course_id) || a.position - b.position);
      const rows = selectedModules.map((module, index) => ({
        module_id: module.id,
        position: nextPosition + index,
      }));
      await linkModulesToClass(selectedClass.id, rows);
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
    if (!selectedClass || unlinkingModuleId) return;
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
      await unlinkClassModule(selectedClass.id, moduleId);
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
        <PageTitle title={t("Turmas")} />
        <p>{t("Gerencie seus grupos, alunos e encontros de aula.")}</p>
      </header>
      <div className="student-toolbar classes-toolbar">
        <label className="directory-search">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("Buscar turma")} aria-label={t("Buscar turmas por nome ou descrição")} />
        </label>
        <details className="class-actions-menu">
          <summary aria-label={t("Abrir ações de turma")} title={t("Ações de turma")}>
            <i className="fa-solid fa-plus" aria-hidden="true"/>
          </summary>
          <div className="class-actions-menu__panel" role="group" aria-label={t("Ações de turma")}>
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
              <i className="fa-solid fa-plus" aria-hidden="true"/><span>{t("Adicionar turma")}</span>
            </button>
            <button type="button" className="class-actions-menu__action" disabled={!managedClass} onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              if (managedClass) openEditClass(managedClass);
            }}>
              <i className="fa-solid fa-pen" aria-hidden="true"/><span>{t("Editar turma")}</span>
            </button>
            <button type="button" className="class-actions-menu__action class-actions-menu__action--danger" disabled={!managedClass || saving} onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              if (managedClass) void deleteClass(managedClass);
            }}>
              <i className="fa-solid fa-trash" aria-hidden="true"/><span>{t("Excluir turma")}</span>
            </button>
          </div>
        </details>
      </div>
      {loadError ? <p className="inline-error" role="alert">{loadError}</p> : null}

      <section className="feature-panel directory-list-panel class-directory-panel" aria-label={t("Turmas")}>
        <div className="directory-list-heading">
          <div><strong>{t("Todas as turmas")}</strong><small>{visibleClasses.length} de {classes.length} turma(s)</small></div>
          <span className="page-count">{visibleClasses.length}</span>
        </div>
        {loading ? <ListSkeleton rows={4} /> :
          !data && queryError ? <p className="inline-error">{loadError}</p> :
          visibleClasses.length === 0 ? (
            <EmptyState
              icon={search ? "fa-filter-circle-xmark" : "fa-chalkboard-user"}
              title={t(search ? "Nenhum resultado" : "Nenhuma turma criada")}
              description={search ? "Ajuste a busca por nome ou descrição." : "Crie a primeira turma pelo botão de adicionar."}
            />
          ) : (
            <div className="class-directory-grid">
              {visibleClasses.map((item) => (
                <article
                  className="class-directory-card class-directory-card--interactive"
                  key={item.id}
                >
                  <div className={`class-directory-card__icon class-directory-card__icon--${item.status}`}>
                    <i className="fa-solid fa-chalkboard-user" />
                  </div>
                  <div className="class-directory-card__body">
                    <div className="class-directory-card__top">
                      <button type="button" className="class-directory-card__name" onClick={() => openClass(item)}>{item.name}</button>

                    </div>
                    <p>{item.description || "Sem descrição adicional."}</p>
                    <div className="class-directory-card__meta">
                      <span><i className="fa-solid fa-video" /> {item.meet_url ? "Meet configurado" : "Sem link de Meet"}</span>
                      <button type="button" className="class-directory-card__open-label" onClick={() => openClass(item)}>Ver alunos <i className="fa-solid fa-chevron-right" /></button>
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
            <div className="class-status-panel__heading">
              <div>
                <strong>{t("Situação da turma")}</strong>
                <small>{t("Altere o status sem precisar procurar o menu geral de ações.")}</small>
              </div>
              <Button type="button" variant="ghost" className="class-add-student-icon" onClick={()=>{
                const current=selectedClass;
                setSelectedClass(null);
                openEditClass(current);
              }} aria-label={t("Editar situação da turma")} title={t("Editar situação da turma")}>
                <i className="fa-solid fa-pen" aria-hidden="true"/>
              </Button>
            </div>
            <div className="class-status-panel__value">
              <span className={"status-pill status-pill--"+selectedClass.status}>{t(classStatusLabel(selectedClass.status))}</span>
            </div>
          </section>
          <div className="class-detail-sections">
            <section className="class-detail-section">
              <div className="class-detail-section__heading class-detail-section__heading--action">
                <div><strong>{t("Alunos da turma")}</strong><small>{detail?.students.filter((student) => student.status === "active").length ?? 0} {t("ativos")} · {detail?.students.length ?? 0} {t("matrícula(s)")}</small></div>
                <Button type="button" variant="ghost" className="class-add-student-icon" onClick={openAddStudents} aria-label={t("Adicionar aluno")} title={t("Adicionar aluno")}>
                  <i className="fa-solid fa-user-plus" aria-hidden="true"/>
                </Button>
              </div>
              {detailLoading ? <ListSkeleton rows={3} /> :
                detailLoadError ? <p className="inline-error" role="alert">{detailLoadError}</p> :
                !detail?.students.length ? (
                  <EmptyState icon="fa-users" title={t("Nenhum aluno matriculado")} description={t("Use Adicionar aluno para escolher entre os cadastros ativos.")} />
                ) : (
                  <div className="class-roster-list">
                    {detail.students.map((student) => (
                      <div className="class-roster-row" key={student.student_id}>
                        <span className="class-roster-row__avatar">{student.full_name.slice(0, 1).toUpperCase()}</span>
                        <strong>{student.full_name}</strong>
                        <span className={"status-pill " + (student.status === "active" ? "status-pill--active" : "")}>{enrollmentStatusLabel(student.status)}</span>
                        {student.status === "active" ? (
                          <button
                            type="button"
                            className="class-module-chip__remove"
                            aria-label={"Remover " + student.full_name + " da turma"}
                            title={t("Remover aluno da turma")}
                            disabled={removingStudentId !== null}
                            onClick={() => void removeStudentFromSelectedClass(student)}
                          >
                            {removingStudentId === student.student_id
                              ? <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"/>
                              : <i className="fa-solid fa-user-minus" aria-hidden="true"/>}
                          </button>
                        ) : <span aria-hidden="true"/>}
                      </div>
                    ))}
                  </div>
                )}
            </section>

            <section className="class-detail-section class-schedule-section">
              <div className="class-detail-section__heading class-detail-section__heading--action">
                <div><strong>{t("Horários de aula")}</strong><small>{t("Defina os dias e horários recorrentes desta turma.")}</small></div>
                <Button type="button" variant="ghost" className="class-add-student-icon" onClick={openScheduleModal}
                  aria-label={t("Adicionar horário recorrente")} title={t("Adicionar horário recorrente")}>
                  <i className="fa-solid fa-calendar-plus" aria-hidden="true"/>
                </Button>
              </div>
              {detailLoading ? <ListSkeleton rows={2}/> :
                (detail?.recurrences ?? []).length ? (
                  <div className="class-schedule-list">
                    {(detail?.recurrences ?? []).map((rule)=>(
                      <article className="class-schedule-row" key={rule.id}>
                        <span className="class-schedule-row__icon"><i className="fa-solid fa-calendar-days" aria-hidden="true"/></span>
                        <div className="class-schedule-row__copy">
                          <strong>{t(classWeekdayLabel(rule.weekday))} · {rule.local_time.slice(0,5)}</strong>
                          <small>{rule.duration_minutes} min · {formatClassDate(rule.starts_on)} {t("até")} {rule.ends_on?formatClassDate(rule.ends_on):t("sem data final")}</small>
                          {rule.meet_url ? <a href={rule.meet_url} target="_blank" rel="noreferrer">{t("Abrir Meet")}</a> : <small>{t("Sem link do Meet")}</small>}
                        </div>
                        <div className="class-schedule-row__actions">
                          <button type="button" className="class-schedule-row__edit"
                            aria-label={"Editar horário de "+classWeekdayLabel(rule.weekday)}
                            title={t("Editar horário")} disabled={cancellingRecurrenceId!==null||savingSchedule}
                            onClick={()=>openEditScheduleModal(rule)}>
                            <i className="fa-solid fa-pen" aria-hidden="true"/>
                          </button>
                          <button type="button" className="class-schedule-row__remove"
                            aria-label={"Remover horário de "+classWeekdayLabel(rule.weekday)+" às "+rule.local_time.slice(0,5)}
                            title={t("Remover horário")} disabled={cancellingRecurrenceId!==null||savingSchedule}
                            onClick={()=>void removeClassSchedule(rule)}>
                            {cancellingRecurrenceId===rule.id
                              ? <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"/>
                              : <i className="fa-solid fa-xmark" aria-hidden="true"/>}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon="fa-calendar-plus" title={t("Nenhum horário recorrente")}
                    description={t("Cadastre aqui os dias fixos e o horário semanal da turma. A agenda geral ficará para encontros avulsos.")}/>
                )
              }
            </section>

            <section className="class-detail-section">
              <div className="class-detail-section__heading class-detail-section__heading--action">
                <div><strong>{t("Módulos vinculados")}</strong><small>{t("Escolha os módulos do curso que esta turma vai trabalhar.")}</small></div>
                <Button
                  type="button"
                  variant="ghost"
                  className="class-add-student-icon"
                  onClick={openLinkModules}
                  disabled={!availableModules.length}
                  aria-label={t("Vincular módulos")}
                  title={t("Vincular módulos")}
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
                        {course ? <small>{course.name}{module?.archived_at ? " · "+t("Arquivado") : ""}</small> : module?.archived_at ? <small>{t("Arquivado")}</small> : null}
                      </span>
                      <button
                        type="button"
                        className="class-module-chip__remove"
                        onClick={() => void removeModuleFromClass(linked.module_id)}
                        disabled={unlinkingModuleId !== null}
                        aria-label={"Remover " + (module ? (defaultTitle ? "Módulo " + String(module.position).padStart(2,"0") : module.title) : "módulo") + " da turma"}
                        title={t("Remover módulo da turma")}
                      >
                        {unlinkingModuleId === linked.module_id
                          ? <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"/>
                          : <i className="fa-solid fa-xmark" aria-hidden="true"/>}
                      </button>
                    </span>;
                  })}
                </div>
              ) : <p className="class-detail-empty">{t("Nenhum módulo vinculado a esta turma.")}</p>}
              {!availableModules.length ? (
                <p className="class-detail-empty">{t("Todos os módulos cadastrados já estão vinculados. Você pode adicionar novos módulos na área Atividades.")}</p>
              ) : null}
            </section>
          </div>
        </Modal>
      ) : null}

      {linkModulesOpen && selectedClass ? (
        <Modal
          title={t("Vincular módulos")}
          description={t("Escolha um ou vários módulos já cadastrados para esta turma.") + " " + t("Você pode acrescentar novos módulos depois, sem criar outro curso.")}
          eyebrow="CONTEÚDO DA TURMA"
          icon="fa-layer-group"
          className="class-modules-modal"
          onClose={() => { if (!linkingModules) setLinkModulesOpen(false); }}
          closeOnBackdrop={!linkingModules}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setLinkModulesOpen(false)} disabled={linkingModules}>Cancelar</Button>
              <Button type="button" onClick={() => void linkSelectedModules()} isLoading={linkingModules} loadingLabel={t("Vinculando...")} disabled={!selectedModuleIds.length}>
                Vincular {selectedModuleIds.length ? selectedModuleIds.length + " módulo(s)" : "módulos"}
              </Button>
            </>
          }
        >
          <div className="class-module-picker">
            <p className="class-module-picker__hint">{t("Os módulos são organizados por curso. Selecione todos os que esta turma deve receber agora.")}</p>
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
              <EmptyState icon="fa-layer-group" title={t("Nenhum módulo disponível")} description={t("Cadastre os módulos em Atividades antes de vinculá-los a uma turma.")}/>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {scheduleOpen && selectedClass ? (
        <FormModal
          title={t(editingRecurrence ? "Editar horário recorrente" : "Horários da turma")}
          description={editingRecurrence
            ? "Altere o horário, a duração ou o Meet. Somente encontros futuros ainda agendados serão atualizados."
            : "Selecione um ou vários dias. O Buddy Class criará os encontros semanais até a data final informada."}
          eyebrow="AGENDA DA TURMA"
          icon="fa-calendar-days"
          className="class-schedule-modal"
          formId="class-weekly-schedule-form"
          onSubmit={submitClassSchedule}
          onClose={() => { if (!savingSchedule) { setScheduleOpen(false); setEditingRecurrence(null); } }}
          isSaving={savingSchedule}
          loadingLabel={t(editingRecurrence ? "Atualizando horário..." : "Salvando horários...")}
          submitLabel={t(editingRecurrence ? "Salvar alterações" : "Salvar horários")}
          disabledSubmit={!scheduleTime || (!editingRecurrence && (!scheduleDays.length || !scheduleStartDate || !scheduleEndDate))}
        >
          {!editingRecurrence ? (
            <fieldset className="class-schedule-days-fieldset">
              <legend>{t("Dias da semana")}</legend>
              <div className="class-schedule-days">
                {CLASS_WEEKDAYS.map((day)=>(
                  <label
                    className={"class-schedule-day"+(scheduleDays.includes(day.value)?" is-selected":"")}
                    key={day.value}
                    title={t(day.label)}
                  >
                    <input type="checkbox" aria-label={t(day.label)} checked={scheduleDays.includes(day.value)} onChange={()=>toggleScheduleDay(day.value)}/>
                    <span aria-hidden="true">{t(day.short)}</span>
                  </label>
                ))}
              </div>
              <small>{t("Você pode selecionar mais de um dia para o mesmo horário.")}</small>
            </fieldset>
          ) : (
            <p className="form-hint">{t("Dia")}: {t(classWeekdayLabel(editingRecurrence.weekday))} · {t("Período")}: {formatClassDate(editingRecurrence.starts_on)} até {editingRecurrence.ends_on ? formatClassDate(editingRecurrence.ends_on) : "sem data final"}. O dia e o período existentes serão preservados.</p>
          )}
          <div className="form-datetime-grid">
            <FormField label="Horário" htmlFor="class-schedule-time">
              <input id="class-schedule-time" type="time" value={scheduleTime} onChange={(event)=>setScheduleTime(event.target.value)} required/>
            </FormField>
            <FormField label="Duração" htmlFor="class-schedule-duration">
              <select id="class-schedule-duration" value={scheduleDuration} onChange={(event)=>setScheduleDuration(event.target.value)}>
                <option value="30">30 min</option><option value="45">45 min</option><option value="60">1 hora</option>
                <option value="90">1h30</option><option value="120">2 horas</option><option value="180">3 horas</option><option value="240">4 horas</option>
              </select>
            </FormField>
          </div>
          {!editingRecurrence ? (
            <div className="form-datetime-grid">
              <FormField label="Iniciar em" htmlFor="class-schedule-start">
                <input id="class-schedule-start" type="date" value={scheduleStartDate} onChange={(event)=>setScheduleStartDate(event.target.value)} required/>
              </FormField>
              <FormField label="Repetir até" htmlFor="class-schedule-end" hint="Limite de 52 encontros por dia selecionado.">
                <input id="class-schedule-end" type="date" min={scheduleStartDate} value={scheduleEndDate} onChange={(event)=>setScheduleEndDate(event.target.value)} required/>
              </FormField>
            </div>
          ) : null}
          <FormField label="Link do Google Meet" htmlFor="class-schedule-meet" optional>
            <input id="class-schedule-meet" type="url" value={scheduleMeetUrl} onChange={(event)=>setScheduleMeetUrl(event.target.value)} placeholder="https://meet.google.com/..."/>
          </FormField>
        </FormModal>
      ) : null}

      {addStudentsOpen && selectedClass ? (
        <Modal
          title={t("Adicionar alunos")}
          description={t("Selecione os alunos ativos que devem participar de") + " " + selectedClass.name + "."}
          eyebrow="TURMAS"
          icon="fa-user-plus"
          className="class-students-modal"
          onClose={() => { if (!linkingStudents) setAddStudentsOpen(false); }}
          closeOnBackdrop={!linkingStudents}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setAddStudentsOpen(false)} disabled={linkingStudents}>Cancelar</Button>
              <Button type="button" onClick={() => void addStudentsToClass()} isLoading={linkingStudents} loadingLabel={t("Vinculando...")} disabled={!selectedStudentIds.length}>
                {t("Vincular")} {selectedStudentIds.length ? "(" + selectedStudentIds.length + ")" : t("alunos")}
              </Button>
            </>
          }
        >
          <div className="class-student-picker">
            <label className="directory-search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true"/>
              <input type="search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder={t("Buscar aluno pelo nome")} aria-label={t("Buscar aluno ativo")}/>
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
                <EmptyState icon="fa-users" title={t("Nenhum aluno disponível")} description={t("Todos os alunos ativos já estão vinculados a esta turma ou ainda não há cadastros ativos.")}/>
              )
            }
          </div>
        </Modal>
      ) : null}

      {createOpen ? (
        <FormModal
          title={t(editingClass ? "Editar turma" : "Nova turma")}
          description={editingClass ? "Atualize o nome, a descrição, o link e a situação da turma." : "Organize os alunos e encontros em um mesmo grupo."}
          eyebrow="TURMAS"
          icon="fa-chalkboard-user"
          className="directory-create-modal"
          formId="create-class-form"
          onSubmit={createClass}
          onClose={() => { if (!saving) setCreateOpen(false); }}
          isSaving={saving}
          loadingLabel={t("Salvando...")}
          submitLabel={t(editingClass ? "Salvar alterações" : "Criar turma")}
        >
          <FormField label="Nome da turma" htmlFor="class-name">
            <input id="class-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required placeholder={t("Ex.: Inglês iniciante — noite")}/>
          </FormField>
          <FormField label="Descrição" htmlFor="class-description" optional>
            <textarea id="class-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder={t("Objetivo ou observações")}/>
          </FormField>
          <FormField label="Link do Google Meet" htmlFor="class-meet" optional>
            <input id="class-meet" type="url" value={meetUrl} onChange={(event) => setMeetUrl(event.target.value)} placeholder="https://meet.google.com/..."/>
          </FormField>
          <div className="class-auxiliary-content-fields">
            <span className="section-heading__eyebrow">{t("CONTEÚDO AUXILIAR DA AULA")}</span>
            <p>{t("Disponibilize um material de apoio, apresentação ou documento para os alunos desta turma.")}</p>
            <FormField label="Nome do conteúdo" htmlFor="class-auxiliary-title" optional>
              <input id="class-auxiliary-title" value={auxiliaryContentTitle} onChange={(event) => setAuxiliaryContentTitle(event.target.value)} maxLength={120} placeholder="Ex.: Material da aula — Food & Drinks"/>
            </FormField>
            <FormField label="Link do conteúdo" htmlFor="class-auxiliary-url" optional>
              <input id="class-auxiliary-url" type="url" value={auxiliaryContentUrl} onChange={(event) => setAuxiliaryContentUrl(event.target.value)} placeholder="https://..."/>
            </FormField>
            <small>{t("O link precisa começar com https:// e ficará visível para os alunos matriculados nesta turma.")}</small>
          </div>
          <FormField label="Situação" htmlFor="class-status">
            <select id="class-status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="planned">{t("Planejada")}</option><option value="active">{t("Ativa")}</option><option value="paused">{t("Pausada")}</option><option value="ended">{t("Encerrada")}</option>
            </select>
          </FormField>
        </FormModal>
      ) : null}
    </section>
  );
}
