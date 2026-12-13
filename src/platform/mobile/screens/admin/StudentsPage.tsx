import { useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { supabase } from "../../../../lib/supabase";
import type { StudentRow } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";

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
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);

  const loadError = queryError
    ? describeSupabaseError("Carregamento dos alunos", queryError)
    : "";

  async function createStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setNotice("");
    setNoticeIsError(false);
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
      setNotice((result?.message ?? "Convite enviado e aluno cadastrado.") + (warnings ? " Atenção: " + warnings : ""));
    } catch (cause) {
      setNotice(describeSupabaseError("Cadastro do aluno", cause));
      setNoticeIsError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="feature-page">
      <PageTitle title="Alunos" count={rows.length} countLabel="alunos" />
      {notice ? <p className={noticeIsError ? "inline-error" : "inline-success"} role="status">{notice}</p> : null}
      <form className="feature-panel form-panel" onSubmit={createStudent}>
        <div className="form-panel__heading">
          <span className="form-panel__icon"><i className="fa-solid fa-user-plus" /></span>
          <div><h2>Novo aluno</h2><small>O aluno receberá um convite por e-mail para ativar o acesso.</small></div>
        </div>
        <label htmlFor="student-full-name">Nome completo</label>
        <input id="student-full-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={160} autoComplete="name" required placeholder="Nome do aluno" />
        <label htmlFor="student-email">E-mail de acesso</label>
        <input id="student-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" required placeholder="aluno@email.com" />
        <label htmlFor="student-phone">Telefone (opcional)</label>
        <input id="student-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} autoComplete="tel" placeholder="(00) 00000-0000" />
        <label htmlFor="student-class">Vincular a uma turma (opcional)</label>
        <select id="student-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
          <option value="">Sem turma por enquanto</option>
          {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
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
                <span className="student-row__copy">
                  <strong>{row.profile?.full_name ?? "Nome não informado"}</strong>
                  <small>{row.profile?.email ?? "Sem e-mail"} · {row.profile?.phone ? row.profile.phone + " · " : ""}Desde {new Date(row.entry_date + "T12:00:00").toLocaleDateString("pt-BR")}</small>
                </span>
                <span className={row.account_status === "active" ? "status-pill status-pill--active" : "status-pill"}>
                  {row.account_status === "active" ? "Ativo" : row.account_status === "invited" ? "Convidado" : "Inativo"}
                </span>
              </article>
            ))}
          </div>}
      </div>
    </section>
  );
}
