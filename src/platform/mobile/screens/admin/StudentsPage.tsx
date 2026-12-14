import { useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { supabase } from "../../../../lib/supabase";
import type { StudentRow } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { Modal } from "../../../../components/ui/Modal";
import { FilterModal } from "../../../../components/ui/FilterModal";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { getStudentDirectory, type StudentDirectoryData } from "../../../../features/students/data";
import { filterStudentDirectory } from "../../../../features/shared/domain";

export function StudentsPage() {
  const { data, isLoading, error: queryError, refetch } = useCachedQuery<StudentDirectoryData>(
    "students:list",
    getStudentDirectory,
    60_000,
  );

  const rows = data?.students ?? [];
  const classes = data?.classes ?? [];
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [classId, setClassId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "invited" | "inactive">("active");
  const [draftStatusFilter, setDraftStatusFilter] = useState<typeof statusFilter>("active");
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingStudentId, setUpdatingStudentId] = useState<string | null>(null);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const { confirm, notify } = useFeedback();

  const loadError = queryError
    ? describeSupabaseError("Carregamento dos alunos", queryError)
    : "";
  const activeCount = rows.filter((row) => row.account_status === "active").length;
  const invitedCount = rows.filter((row) => row.account_status === "invited").length;
  const inactiveCount = rows.filter((row) => row.account_status === "inactive").length;
  const visibleRows = filterStudentDirectory({
    rows,
    search,
    status: statusFilter,
    getName: (row) => row.profile?.full_name ?? "",
    getStatus: (row) => row.account_status,
  });

  function openFilters() {
    setDraftStatusFilter(statusFilter);
    setFilterOpen(true);
  }

  function openCreateModal() {
    setFullName("");
    setEmail("");
    setPhone("");
    setClassId("");
    setCreateOpen(true);
  }

  async function createStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || saving) return;
    setSaving(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("invite-student", {
        body: {
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || null,
          class_id: classId || null,
        },
      });
      if (error) {
        let message = error.message;
        if (error.context instanceof Response) {
          try {
            const payload = await error.context.json() as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Keep the original Functions error.
          }
        }
        throw new Error(message);
      }
      if (result?.error) throw new Error(String(result.error));
      setCreateOpen(false);
      setFullName("");
      setEmail("");
      setPhone("");
      setClassId("");
      invalidateCachedQueries("students:list");
      await refetch();
      const warnings = Array.isArray(result?.warnings) ? result.warnings.filter(Boolean).join(" ") : "";
      notify((result?.message ?? "Convite enviado e aluno cadastrado.") + (warnings ? " Atenção: " + warnings : ""), warnings ? "warning" : "success");
    } catch (cause) {
      notify(describeSupabaseError("Cadastro do aluno", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  async function changeStudentStatus(row: StudentRow) {
    if (!supabase || updatingStudentId) return;
    const nextStatus = row.account_status === "inactive" ? "active" : "inactive";
    const studentName = row.profile?.full_name ?? "este aluno";
    const isActive = row.account_status === "active";
    const isInvited = row.account_status === "invited";
    const confirmed = await confirm({
      title: isActive ? "Inativar acesso do aluno?" : isInvited ? "Cancelar convite?" : "Reativar acesso do aluno?",
      description: isActive
        ? `${studentName} perderá o acesso às áreas de aluno. O histórico e os registros serão preservados.`
        : isInvited
          ? `O convite de ${studentName} será marcado como inativo. O cadastro permanecerá no histórico.`
          : `${studentName} voltará a acessar o Buddy Class com o cadastro e o histórico existentes.`,
      confirmLabel: isActive ? "Inativar acesso" : isInvited ? "Cancelar convite" : "Reativar acesso",
      tone: isActive || isInvited ? "danger" : "primary",
      icon: isActive ? "fa-user-lock" : isInvited ? "fa-envelope-circle-xmark" : "fa-user-check",
    });
    if (!confirmed) return;
    setUpdatingStudentId(row.profile_id);
    try {
      const { error } = await supabase.from("student_profiles")
        .update({ account_status: nextStatus })
        .eq("profile_id", row.profile_id);
      if (error) throw error;
      invalidateCachedQueries("students:list");
      invalidateCachedQueries("home:dashboard:");
      await refetch();
      setExpandedStudentId(null);
      notify(
        nextStatus === "active"
          ? "Acesso do aluno reativado."
          : row.account_status === "invited"
            ? "Convite cancelado. O acesso permanece bloqueado."
            : "Acesso do aluno inativado.",
        "success",
      );
    } catch (cause) {
      notify(describeSupabaseError("Atualização do acesso do aluno", cause), "error");
    } finally {
      setUpdatingStudentId(null);
    }
  }

  return (
    <section className="feature-page directory-page">
      <div className="dashboard-metrics students-overview" aria-label="Resumo dos alunos">
        <button
          type="button"
          className={"metric-card metric-card--interactive" + (statusFilter === "active" ? " is-selected" : "")}
          aria-pressed={statusFilter === "active"}
          onClick={() => {
            const next = statusFilter === "active" ? "all" : "active";
            setStatusFilter(next);
            setDraftStatusFilter(next);
          }}
        >
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--green" aria-hidden="true"><i className="fa-solid fa-user-check" /></span>
            <strong>{activeCount}</strong>
          </span>
          <span>Ativos</span>
        </button>
        <button
          type="button"
          className={"metric-card metric-card--interactive" + (statusFilter === "invited" ? " is-selected" : "")}
          aria-pressed={statusFilter === "invited"}
          onClick={() => {
            const next = statusFilter === "invited" ? "all" : "invited";
            setStatusFilter(next);
            setDraftStatusFilter(next);
          }}
        >
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--amber" aria-hidden="true"><i className="fa-solid fa-envelope" /></span>
            <strong>{invitedCount}</strong>
          </span>
          <span>Convites</span>
        </button>
        <button
          type="button"
          className={"metric-card metric-card--interactive" + (statusFilter === "inactive" ? " is-selected" : "")}
          aria-pressed={statusFilter === "inactive"}
          onClick={() => {
            const next = statusFilter === "inactive" ? "all" : "inactive";
            setStatusFilter(next);
            setDraftStatusFilter(next);
          }}
        >
          <span className="metric-card__top">
            <span className="metric-card__icon metric-card__icon--slate" aria-hidden="true"><i className="fa-solid fa-user-lock" /></span>
            <strong>{inactiveCount}</strong>
          </span>
          <span>Inativos</span>
        </button>
      </div>

      <div className="student-toolbar">
        <label className="directory-search">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar aluno pelo nome" aria-label="Buscar alunos pelo nome completo" />
        </label>
        <button
          type="button"
          className={filterOpen || statusFilter !== "all" ? "student-toolbar__icon-button is-active" : "student-toolbar__icon-button"}
          aria-label="Filtrar alunos"
          aria-expanded={filterOpen}
          onClick={openFilters}
        >
          <i className="fa-solid fa-sliders" aria-hidden="true" />
          {statusFilter !== "all" ? <span className="student-toolbar__filter-indicator" /> : null}
        </button>
        <button type="button" className="student-toolbar__add" onClick={openCreateModal} aria-label="Adicionar aluno">
          <i className="fa-solid fa-user-plus" aria-hidden="true" />
        </button>
      </div>
      {filterOpen ? (
        <FilterModal
          description="Escolha quais alunos deseja visualizar."
          onClose={() => setFilterOpen(false)}
          onClear={() => setDraftStatusFilter("all")}
          onApply={() => { setStatusFilter(draftStatusFilter); setFilterOpen(false); }}
        >
          <FormField label="Status" htmlFor="students-status-filter">
            <select id="students-status-filter" value={draftStatusFilter} onChange={(event) => setDraftStatusFilter(event.target.value as typeof draftStatusFilter)}>
              <option value="all">Todos os status ({rows.length})</option>
              <option value="active">Ativos ({activeCount})</option>
              <option value="invited">Convites ({invitedCount})</option>
              <option value="inactive">Inativos ({inactiveCount})</option>
            </select>
          </FormField>
        </FilterModal>
      ) : null}

      <section className="feature-panel directory-list-panel">
        <div className="directory-list-heading">
          <div>
            <strong>{statusFilter === "active" ? "Alunos ativos" : statusFilter === "invited" ? "Convites pendentes" : statusFilter === "inactive" ? "Alunos inativos" : "Todos os alunos"}</strong>
            <small>{statusFilter === "active" ? "Alunos com acesso liberado ao Buddy Class." : "Consulte cadastros e gerencie os acessos."}</small>
          </div>
          <span className="page-count">{rows.length}</span>
        </div>
        {loadError && rows.length > 0 ? <p className="inline-error" role="alert">A atualização falhou; mostrando os dados salvos anteriormente. {loadError}</p> : null}
        {isLoading ? <ListSkeleton rows={4} /> :
          !data && queryError ? <p className="inline-error" role="alert">{loadError}</p> :
          visibleRows.length === 0 ? (
            <EmptyState
              icon={search || statusFilter !== "all" ? "fa-filter-circle-xmark" : "fa-users"}
              title={search || statusFilter !== "all" ? "Nenhum resultado" : "Nenhum aluno cadastrado"}
              description={search || statusFilter !== "all" ? "Ajuste a busca ou escolha outra situação no filtro." : "Cadastre o primeiro aluno pelo botão de adicionar. Ele receberá um convite para ativar o acesso."}
            />
          ) : (
            <div className="student-list">
              {visibleRows.map((row) => (
                <article className="student-row directory-student-row" key={row.profile_id}>
                  <span className={`student-row__avatar student-row__avatar--${row.account_status}`}>
                    {(row.profile?.full_name ?? "A").slice(0, 1).toUpperCase()}
                  </span>
                  <div className="student-row__copy">
                    <div className="directory-student-row__identity">
                      <strong>{row.profile?.full_name ?? "Nome não informado"}</strong>
                      {row.account_status === "active" ? (
                        <button
                          className="student-row__quick-action student-row__quick-action--deactivate"
                          type="button"
                          onClick={() => void changeStudentStatus(row)}
                          disabled={updatingStudentId !== null}
                          aria-label={"Inativar acesso de " + (row.profile?.full_name ?? "aluno")}
                          title="Inativar aluno"
                        >
                          <i className={updatingStudentId === row.profile_id ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-xmark"} aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          className="compact-row__edit"
                          type="button"
                          onClick={() => setExpandedStudentId(current => current === row.profile_id ? null : row.profile_id)}
                          disabled={updatingStudentId !== null}
                          aria-expanded={expandedStudentId === row.profile_id}
                          aria-controls={"student-actions-" + row.profile_id}
                          aria-label={(expandedStudentId === row.profile_id ? "Ocultar ações de " : "Mostrar ações de ") + (row.profile?.full_name ?? "aluno")}
                          title="Outras ações"
                        >
                          <i className="fa-solid fa-ellipsis" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {row.profile?.email ? (
                      <a className="directory-student-row__email" href={"mailto:" + row.profile.email}>{row.profile.email}</a>
                    ) : (
                      <small className="directory-student-row__email directory-student-row__email--missing">E-mail não informado</small>
                    )}
                    {statusFilter !== "active" ? (
                      <div className="student-row__footer">
                        <span className={"status-pill status-pill--" + row.account_status}>
                          {row.account_status === "active" ? "Ativo" : row.account_status === "invited" ? "Convidado" : "Inativo"}
                        </span>
                      </div>
                    ) : null}
                    {row.account_status !== "active" && expandedStudentId === row.profile_id ? (
                      <div className="student-row__expanded-actions" id={"student-actions-" + row.profile_id}>
                        <button
                          className={row.account_status === "inactive" ? "text-button student-row__action" : "text-button text-button--danger student-row__action"}
                          type="button"
                          onClick={() => void changeStudentStatus(row)}
                          disabled={updatingStudentId !== null}
                        >
                          {updatingStudentId === row.profile_id ? "Atualizando..." : row.account_status === "invited" ? "Cancelar convite" : "Reativar acesso"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <small className="directory-student-row__date">Desde {new Date(row.entry_date + "T12:00:00").toLocaleDateString("pt-BR")}</small>
                </article>
              ))}
            </div>
          )}
      </section>

      {createOpen ? (
        <Modal
          title="Novo aluno"
          description="O aluno receberá um convite por e-mail para ativar o acesso."
          eyebrow="ALUNOS"
          icon="fa-user-plus"
          className="directory-create-modal"
          onClose={() => { if (!saving) setCreateOpen(false); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancelar</Button>
              <Button type="submit" form="create-student-form" isLoading={saving} loadingLabel="Enviando convite...">Cadastrar aluno</Button>
            </>
          }
        >
          <form id="create-student-form" className="modal-form" onSubmit={createStudent}>
            <FormField label="Nome completo" htmlFor="student-full-name">
              <input id="student-full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={160} autoComplete="name" required placeholder="Nome do aluno" />
            </FormField>
            <FormField label="E-mail de acesso" htmlFor="student-email">
              <input id="student-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" required placeholder="aluno@email.com" />
            </FormField>
            <FormField label="Telefone" htmlFor="student-phone" optional>
              <input id="student-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} autoComplete="tel" placeholder="(00) 00000-0000" />
            </FormField>
            <FormField label="Vincular a uma turma" htmlFor="student-class" optional>
              <select id="student-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
                <option value="">Sem turma por enquanto</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </FormField>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
