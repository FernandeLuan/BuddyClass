import { useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import type { StudentRow } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { Modal } from "../../../../components/ui/Modal";
import { FormModal } from "../../../../components/ui/FormModal";
import { FilterModal } from "../../../../components/ui/FilterModal";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { getStudentDirectory, inviteStudent, InviteStudentError, updateStudentAccountStatus, updateStudentDetails, type StudentDirectoryData } from "../../../../features/students/data";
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
  const [createError, setCreateError] = useState("");
  const [canLinkExistingAccount, setCanLinkExistingAccount] = useState(false);
  const [updatingStudentId, setUpdatingStudentId] = useState<string | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentRow | null>(null);
  const [editingStudent, setEditingStudent] = useState(false);
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [savingStudentEdit, setSavingStudentEdit] = useState(false);
  const { notify } = useFeedback();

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
    setCreateError("");
    setCanLinkExistingAccount(false);
    setCreateOpen(true);
  }

  async function submitStudent(linkExistingAccount: boolean) {
    if (saving) return;
    setSaving(true);
    setCreateError("");
    setCanLinkExistingAccount(false);
    try {
      const result = await inviteStudent({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
        classId: classId || null,
        linkExistingAccount,
      });
      setCreateOpen(false);
      setFullName("");
      setEmail("");
      setPhone("");
      setClassId("");
      setCreateError("");
      setCanLinkExistingAccount(false);
      invalidateCachedQueries("students:list");
      let refreshFailed = false;
      try {
        await refetch();
      } catch {
        refreshFailed = true;
      }
      const warnings = [
        ...(Array.isArray(result?.warnings) ? result.warnings.filter(Boolean) : []),
        ...(refreshFailed ? ["O cadastro foi concluído, mas a lista não pôde ser atualizada agora."] : []),
      ];
      notify(
        (result?.message ?? "Aluno cadastrado com sucesso.") + (warnings.length ? " Atenção: " + warnings.join(" ") : ""),
        warnings.length ? "warning" : "success",
      );
    } catch (cause) {
      const message = cause instanceof Error
        ? cause.message
        : describeSupabaseError("Cadastro do aluno", cause);
      const linkAvailable = cause instanceof InviteStudentError
        && cause.code === "AUTH_USER_EXISTS_NO_PROFILE";
      setCreateError(message);
      setCanLinkExistingAccount(linkAvailable);
      if (!linkAvailable) notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  function createStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitStudent(false);
  }

  function clearCreateError() {
    setCreateError("");
    setCanLinkExistingAccount(false);
  }

  async function changeStudentStatus(row: StudentRow) {
    if (updatingStudentId) return;
    const nextStatus = row.account_status === "inactive" ? "active" : "inactive";
    const studentName = row.profile?.full_name ?? "este aluno";
    setUpdatingStudentId(row.profile_id);
    try {
      await updateStudentAccountStatus(row.profile_id, nextStatus);
      invalidateCachedQueries("students:list");
      invalidateCachedQueries("home:dashboard:");
      await refetch();
      setSelectedStudent(null);
      notify(
        nextStatus === "active"
          ? "Acesso do aluno reativado."
          : row.account_status === "invited"
            ? "Convite cancelado. O acesso permanece bloqueado."
            : "Acesso de " + studentName + " inativado.",
        "success",
      );
    } catch (cause) {
      notify(describeSupabaseError("Atualização do acesso do aluno", cause), "error");
    } finally {
      setUpdatingStudentId(null);
    }
  }

  function openStudentEditor(row: StudentRow) {
    setEditFullName(row.profile?.full_name ?? "");
    setEditPhone(row.profile?.phone ?? "");
    setEditingStudent(true);
  }

  async function saveStudentDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStudent || savingStudentEdit) return;
    setSavingStudentEdit(true);
    try {
      const fullNameValue = editFullName.trim();
      const phoneValue = editPhone.trim() || null;
      await updateStudentDetails(selectedStudent.profile_id, {
        fullName: fullNameValue,
        phone: phoneValue,
      });
      const updated: StudentRow = {
        ...selectedStudent,
        profile: {
          full_name: fullNameValue,
          email: selectedStudent.profile?.email ?? null,
          phone: phoneValue,
        },
      };
      setSelectedStudent(updated);
      setEditingStudent(false);
      invalidateCachedQueries("students:list");
      invalidateCachedQueries("classes:detail:");
      invalidateCachedQueries("home:dashboard:");
      invalidateCachedQueries("admin:finance");
      invalidateCachedQueries("admin:activities:responses");
      await refetch();
      notify("Cadastro do aluno atualizado.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Edição do cadastro do aluno", cause), "error");
    } finally {
      setSavingStudentEdit(false);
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
            <h2>{statusFilter === "active" ? "Alunos ativos" : statusFilter === "invited" ? "Convites pendentes" : statusFilter === "inactive" ? "Alunos inativos" : "Todos os alunos"}</h2>
            <p className="form-hint">{statusFilter === "active" ? "Alunos com acesso liberado ao Buddy Class." : "Consulte cadastros e gerencie os acessos."}</p>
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
                <button
                  type="button"
                  className="student-row directory-student-row directory-student-row--button"
                  key={row.profile_id}
                  onClick={() => setSelectedStudent(row)}
                  disabled={updatingStudentId !== null}
                  aria-label={"Abrir detalhes de " + (row.profile?.full_name ?? "aluno")}
                >
                  <span className="student-row__copy">
                    <strong>{row.profile?.full_name ?? "Nome não informado"}</strong>
                    {row.profile?.email ? (
                      <span className="directory-student-row__email">{row.profile.email}</span>
                    ) : (
                      <span className="directory-student-row__email directory-student-row__email--missing">E-mail não informado</span>
                    )}
                    {statusFilter !== "active" ? (
                      <span className="student-row__footer">
                        <span className={"status-pill status-pill--" + row.account_status}>
                          {row.account_status === "active" ? "Ativo" : row.account_status === "invited" ? "Convidado" : "Inativo"}
                        </span>
                      </span>
                    ) : null}
                  </span>
                  <small className="directory-student-row__date">Desde {new Date(row.entry_date + "T12:00:00").toLocaleDateString("pt-BR")}</small>
                  <i className="fa-solid fa-chevron-right directory-student-row__chevron" aria-hidden="true"/>
                </button>
              ))}
            </div>
          )}
      </section>

      {selectedStudent && !editingStudent ? (
        <Modal
          title={selectedStudent.profile?.full_name ?? "Detalhes do aluno"}
          description="Gerencie o acesso deste aluno ao Buddy Class. O histórico das aulas e das atividades é preservado."
          eyebrow="ALUNOS"
          icon="fa-user"
          tone={selectedStudent.account_status === "active" ? "warning" : "primary"}
          className="directory-detail-modal"
          onClose={() => { if (!updatingStudentId) setSelectedStudent(null); }}
          closeOnBackdrop={!updatingStudentId}
          footer={
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={updatingStudentId !== null || savingStudentEdit}
                onClick={() => openStudentEditor(selectedStudent)}
              >
                <i className="fa-solid fa-pen" aria-hidden="true"/> Editar cadastro
              </Button>
              <Button
                type="button"
                variant={selectedStudent.account_status === "inactive" ? "primary" : "danger"}
                isLoading={updatingStudentId === selectedStudent.profile_id}
                loadingLabel="Atualizando..."
                disabled={updatingStudentId !== null || savingStudentEdit}
                onClick={() => void changeStudentStatus(selectedStudent)}
              >
                {selectedStudent.account_status === "active" ? "Inativar acesso" : selectedStudent.account_status === "invited" ? "Cancelar convite" : "Reativar acesso"}
              </Button>
            </>
          }
        >
          <div className="directory-detail">
            <div><span>E-mail</span><strong>{selectedStudent.profile?.email ?? "Não informado"}</strong></div>
            <div><span>Telefone</span><strong>{selectedStudent.profile?.phone || "Não informado"}</strong></div>
            <div><span>Status do acesso</span><strong>{selectedStudent.account_status === "active" ? "Ativo" : selectedStudent.account_status === "invited" ? "Convite pendente" : "Inativo"}</strong></div>
            <div><span>Cadastro desde</span><strong>{new Date(selectedStudent.entry_date + "T12:00:00").toLocaleDateString("pt-BR")}</strong></div>
            <p className="form-hint">Este controle libera ou bloqueia o acesso ao Buddy Class; ele não cria nem altera a senha do aluno. Para trocar uma senha, o aluno deve usar “Esqueci minha senha” na tela de login.</p>
          </div>
        </Modal>
      ) : null}

      {editingStudent && selectedStudent ? (
        <FormModal
          title="Editar cadastro"
          description="Atualize o nome e o telefone do aluno. O e-mail é a identidade de acesso e deve ser alterado por um fluxo próprio do Supabase Auth."
          eyebrow="ALUNOS"
          icon="fa-user-pen"
          className="directory-create-modal"
          formId="edit-student-form"
          onSubmit={saveStudentDetails}
          onClose={() => { if (!savingStudentEdit) setEditingStudent(false); }}
          isSaving={savingStudentEdit}
          loadingLabel="Salvando..."
          submitLabel="Salvar alterações"
        >
          <FormField label="Nome completo" htmlFor="student-edit-full-name">
            <input id="student-edit-full-name" value={editFullName} onChange={(event) => setEditFullName(event.target.value)} maxLength={160} autoComplete="name" required placeholder="Nome do aluno"/>
          </FormField>
          <FormField label="E-mail de acesso" htmlFor="student-edit-email" hint="Para alterar o e-mail de login, é necessário atualizar a identidade no Auth.">
            <input id="student-edit-email" type="email" value={selectedStudent.profile?.email ?? ""} disabled/>
          </FormField>
          <FormField label="Telefone" htmlFor="student-edit-phone" optional>
            <input id="student-edit-phone" type="tel" value={editPhone} onChange={(event) => setEditPhone(event.target.value)} maxLength={30} autoComplete="tel" placeholder="(00) 00000-0000"/>
          </FormField>
        </FormModal>
      ) : null}

      {createOpen ? (
        <FormModal
          title="Novo aluno"
          description="O aluno receberá um convite por e-mail para ativar o acesso."
          eyebrow="ALUNOS"
          icon="fa-user-plus"
          className="directory-create-modal"
          formId="create-student-form"
          onSubmit={createStudent}
          onClose={() => { if (!saving) setCreateOpen(false); }}
          isSaving={saving}
          loadingLabel="Cadastrando aluno..."
          submitLabel="Cadastrar aluno"
        >
          <FormField label="Nome completo" htmlFor="student-full-name">
            <input id="student-full-name" value={fullName} onChange={(event) => { setFullName(event.target.value); clearCreateError(); }} maxLength={160} autoComplete="name" required placeholder="Nome do aluno"/>
          </FormField>
          <FormField label="E-mail de acesso" htmlFor="student-email">
            <input id="student-email" type="email" value={email} onChange={(event) => { setEmail(event.target.value); clearCreateError(); }} maxLength={254} autoComplete="email" required placeholder="aluno@email.com"/>
          </FormField>
          <p className="form-hint">Enviaremos um convite por e-mail. O aluno define a própria senha ao aceitar ou entra com Google usando esse mesmo e-mail.</p>
          <FormField label="Telefone" htmlFor="student-phone" optional>
            <input id="student-phone" type="tel" value={phone} onChange={(event) => { setPhone(event.target.value); clearCreateError(); }} maxLength={30} autoComplete="tel" placeholder="(00) 00000-0000"/>
          </FormField>
          <FormField label="Vincular a uma turma" htmlFor="student-class" optional>
            <select id="student-class" value={classId} onChange={(event) => { setClassId(event.target.value); clearCreateError(); }}>
              <option value="">Sem turma por enquanto</option>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </FormField>
          {createError ? (
            <div className="student-invite-error" role="alert">
              <p className="inline-error">{createError}</p>
              {canLinkExistingAccount ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void submitStudent(true)}
                >
                  Vincular conta existente como aluno
                </Button>
              ) : null}
            </div>
          ) : null}
        </FormModal>
      ) : null}
    </section>
  );
}
