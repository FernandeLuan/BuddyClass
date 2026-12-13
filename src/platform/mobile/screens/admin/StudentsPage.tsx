import { describeSupabaseError } from "../../../../lib/supabaseError";
import { supabase } from "../../../../lib/supabase";
import type { StudentRow } from "../../../../app/types";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery } from "../../../../lib/queryCache";

export function StudentsPage() {
  const { data, isLoading: loading, error: queryError } = useCachedQuery<StudentRow[]>(
    "students:list",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const { data: rows, error } = await supabase
        .from("student_profiles")
        .select("profile_id, account_status, entry_date, profile:profiles!student_profiles_profile_id_fkey(full_name,email,phone)")
        .order("entry_date", { ascending: false });
      if (error) throw error;
      return (rows ?? []) as unknown as StudentRow[];
    },
    60_000,
  );

  const rows = data ?? [];
  const error = queryError
    ? describeSupabaseError("Carregamento dos alunos", queryError)
    : "";

  return (
    <section className="feature-page">
      <PageTitle title="Alunos" count={rows.length} countLabel="alunos" />
      <div className="feature-panel">
        {error && data ? <p className="inline-error" role="alert">A atualização falhou; mostrando os dados salvos anteriormente. {error}</p> : null}
        {loading ? <ListSkeleton rows={4} /> :
          !data && queryError ? <p className="inline-error" role="alert">{error}</p> :
          rows.length === 0 ? <EmptyState icon="fa-users" title="Nenhum aluno cadastrado" description="As contas de aluno aparecerão aqui depois de serem criadas pelo fluxo seguro de convite." /> :
          <div className="student-list">
            {rows.map((row) => (
              <article className="student-row" key={row.profile_id}>
                <span className="student-row__avatar">{(row.profile?.full_name ?? "A").slice(0, 1).toUpperCase()}</span>
                <span className="student-row__copy">
                  <strong>{row.profile?.full_name ?? "Nome não informado"}</strong>
                  <small>{row.profile?.email ?? "Sem e-mail"} · Desde {new Date(row.entry_date + "T12:00:00").toLocaleDateString("pt-BR")}</small>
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
