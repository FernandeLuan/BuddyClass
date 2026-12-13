import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useEffect, useState } from "react";
import { supabase } from "../../../../lib/supabase";
import type { StudentRow } from "../../../../app/types";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";

export function StudentsPage() {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const { data, error: queryError } = await supabase
          .from("student_profiles")
          .select("profile_id, account_status, entry_date, profile:profiles!student_profiles_profile_id_fkey(full_name,email,phone)")
          .order("entry_date", { ascending: false });
        if (queryError) throw queryError;
        if (active) setRows((data ?? []) as unknown as StudentRow[]);
      } catch (cause) {
        if (active) setError(describeSupabaseError("Carregamento dos alunos", cause));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <section className="feature-page">
      <div className="page-heading">
        <div><span className="section-heading__eyebrow">GESTÃO DE PESSOAS</span><h1>Alunos</h1><p>Contas individuais e situação de acesso.</p></div>
        <span className="page-count">{rows.length}</span>
      </div>
      <div className="feature-panel">
        {loading ? <ListSkeleton rows={4} /> :
          error ? <p className="inline-error" role="alert">{error}</p> :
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
      <p className="page-footnote">Convites e criação de contas ainda dependem do fluxo administrativo seguro. Não há cadastro público.</p>
    </section>
  );
}
