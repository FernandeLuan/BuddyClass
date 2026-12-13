import { useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { supabase } from "../../../../lib/supabase";
import type { StudentRow } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";

type StudentData = {
  students: StudentRow[];
  classes: { id: string; name: string }[];
};

export function StudentsPage() {
  const { data, isLoading, error: queryError, refetch } = useCachedQuery<StudentData>(
    "students:list",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const [studentQuery, classQuery] = await Promise.all([
        supabase
          .from("student_profiles")
          .select("profile_id,account_status,entry_date,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,email,phone,role)")
          .eq("profile.role", "student")
          .order("entry_date", { ascending: false }),
        supabase.from("classes").select("id,name").order("name"),
      ]);
      if (studentQuery.error) throw studentQuery.error;
      if (classQuery.error) throw classQuery.error;
      return {
        students: (studentQuery.data ?? []) as unknown as StudentRow[],
        classes: (classQuery.data ?? []) as { id: string; name: string }[],
      };
    },
    60_000,
  );

  const rows = data?.students ?? [];
  const classes = data?.classes ?? [];
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [classId, setClassId] = useState("");
  const [saving, setSaving] = useState(false);
  const [updatingStudentId, setUpdatingStudentId] = useState<string | null>(null);
  const { confirm, notify } = useFeedback();

  const loadError = queryError
    ? describeSupabaseError("Carregamento dos alunos", queryError)
    : "";

  async function createStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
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
      const { error } = await supabase
        .from("student_profiles")
        .update({ account_status: nextStatus })
        .eq("profile_id", row.profile_id);
      if (error) throw error;

      invalidateCachedQueries("students:list");
      await refetch();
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
    <section className="feature-page">
      <PageTitle title="Alunos" count={rows.length} countLabel="alunos" />
      <form className="feature-panel form-panel" onSubmit={createStudent}>
        <div className="form-panel__heading">
          <span className="form-panel__icon"><i className="fa-solid fa-user-plus" /></span>
          <div><h2>Novo aluno</h2><small>O aluno receberá um convite por e-mail para ativar o acesso.</small></div>
        </div>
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
        {loadError && rows.length === 0 ? <p className="inline-error" role="alert">{loadError}</p> : null}
        <Button type="submit" isLoading={saving} loadingLabel="Enviando convite...">Cadastrar aluno e enviar convite</Button>
      </form>
      <div className="feature-panel">
        {loadError && rows.length > 0 ? <p className="inline-error" role="alert">A atualização falhou; mostrando os dados salvos anteriormente. {loadError}</p> : null}
        {isLoading ? <ListSkeleton rows={4} /> :
          !data && queryError ? <p className="inline-error" role="alert">{loadError}</p> :
          rows.length === 0 ? <EmptyState icon="fa-users" title="Nenhum aluno cadastrado" description="Cadastre o primeiro aluno pelo formulário acima. Ele receberá um convite para ativar o acesso." /> :
          <div className="student-list">
            {rows.map((row) => (
              <article className="student-row" key={row.profile_id}>
                <span className="student-row__avatar">{(row.profile?.full_name ?? "A").slice(0, 1).toUpperCase()}</span>
                <div className="student-row__copy">
                  <strong>{row.profile?.full_name ?? "Nome não informado"}</strong>
                  <small>{row.profile?.email ?? "Sem e-mail"} · {row.profile?.phone ? row.profile.phone + " · " : ""}Desde {new Date(row.entry_date + "T12:00:00").toLocaleDateString("pt-BR")}</small>
                  <div className="student-row__footer">
                    <span className={`status-pill status-pill--${row.account_status}`}>
                      {row.account_status === "active" ? "Ativo" : row.account_status === "invited" ? "Convidado" : "Inativo"}
                    </span>
                    <button
                      className={row.account_status === "inactive" ? "text-button student-row__action" : "text-button text-button--danger student-row__action"}
                      type="button"
                      onClick={() => void changeStudentStatus(row)}
                      disabled={updatingStudentId !== null}
                      aria-label={row.account_status === "active" ? "Inativar acesso de " + (row.profile?.full_name ?? "aluno") : row.account_status === "invited" ? "Cancelar convite de " + (row.profile?.full_name ?? "aluno") : "Reativar acesso de " + (row.profile?.full_name ?? "aluno")}
                    >
                      {updatingStudentId === row.profile_id ? "Atualizando..." : row.account_status === "active" ? "Inativar acesso" : row.account_status === "invited" ? "Cancelar convite" : "Reativar acesso"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>}
      </div>
    </section>
  );
}
