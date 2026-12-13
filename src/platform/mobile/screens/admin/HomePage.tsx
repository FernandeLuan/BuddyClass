import { useEffect, useState } from "react";
import { BuddyMascot3D } from "../../../../components/mascot/BuddyMascot3D";
import { EmptyState } from "../../../../components/ui/EmptyState";
import type { AdminPage } from "../../../../app/types";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";

type DashboardData = {
  lessonsToday: number;
  pendingCorrections: number;
  activeStudents: number;
  upcoming: Array<{
    id: string;
    class_id: string;
    starts_at: string;
    duration_minutes: number;
    meet_url: string | null;
    class_name: string;
  }>;
};

type HomePageProps = {
  displayName: string;
  onNavigate: (page: AdminPage) => void;
};

const initialDashboard: DashboardData = {
  lessonsToday: 0,
  pendingCorrections: 0,
  activeStudents: 0,
  upcoming: [],
};

export function HomePage({ displayName, onNavigate }: HomePageProps) {
  const [dashboard, setDashboard] = useState<DashboardData>(initialDashboard);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const firstName = displayName.trim().split(/\s+/)[0] || "professor";

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      if (!supabase) {
        setLoading(false);
        setError("O Supabase ainda não está configurado neste ambiente.");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const now = new Date();
        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);
        const tomorrowStart = new Date(todayStart);
        tomorrowStart.setDate(tomorrowStart.getDate() + 1);

        const [
          todayResult,
          studentsResult,
          responsesResult,
          evaluationsResult,
          upcomingResult,
          classesResult,
        ] = await Promise.all([
          supabase
            .from("class_sessions")
            .select("id", { count: "exact", head: true })
            .gte("starts_at", todayStart.toISOString())
            .lt("starts_at", tomorrowStart.toISOString())
            .neq("status", "canceled"),
          supabase
            .from("student_profiles")
            .select("profile_id", { count: "exact", head: true })
            .eq("account_status", "active"),
          supabase.from("student_responses").select("id").limit(1000),
          supabase.from("evaluation_attempts").select("response_id").limit(1000),
          supabase
            .from("class_sessions")
            .select("id,class_id,starts_at,duration_minutes,meet_url")
            .gte("starts_at", now.toISOString())
            .neq("status", "canceled")
            .order("starts_at")
            .limit(4),
          supabase.from("classes").select("id,name"),
        ]);

        const results = [
          todayResult,
          studentsResult,
          responsesResult,
          evaluationsResult,
          upcomingResult,
          classesResult,
        ];
        const failed = results.find((result) => result.error);
        if (failed?.error) throw failed.error;

        const responses = (responsesResult.data ?? []) as Array<{ id: string }>;
        const evaluations = (evaluationsResult.data ?? []) as Array<{ response_id: string }>;
        const evaluatedResponseIds = new Set(evaluations.map((item) => item.response_id));
        const classes = (classesResult.data ?? []) as Array<{ id: string; name: string }>;
        const classNames = new Map(classes.map((item) => [item.id, item.name]));
        const upcomingRows = (upcomingResult.data ?? []) as Array<{
          id: string;
          class_id: string;
          starts_at: string;
          duration_minutes: number;
          meet_url: string | null;
        }>;

        if (!active) return;

        setDashboard({
          lessonsToday: todayResult.count ?? 0,
          pendingCorrections: responses.filter((item) => !evaluatedResponseIds.has(item.id)).length,
          activeStudents: studentsResult.count ?? 0,
          upcoming: upcomingRows.map((item) => ({
            ...item,
            class_name: classNames.get(item.class_id) ?? "Turma",
          })),
        });
      } catch (cause) {
        if (active) setError(describeSupabaseError("Carregamento do painel", cause));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => { active = false; };
  }, []);

  return (
    <div className="page-stack">
      <section className="welcome-hero">
        <div className="welcome-hero__copy">
          <span className="welcome-hero__eyebrow">SEU PAINEL DE ENSINO</span>
          <h1>{greeting}, {firstName}.</h1>
          <p>Vamos deixar suas aulas de inglês organizadas e seus alunos avançando um passo de cada vez.</p>
          <button className="welcome-hero__action" type="button" onClick={() => onNavigate("Agenda")}>
            Ver agenda <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </button>
        </div>
        <BuddyMascot3D size="large" mode="idle" />
      </section>

      <section className="dashboard-metrics" aria-label="Resumo do dia" aria-busy={loading}>
        <article className="metric-card">
          <span className="metric-card__icon metric-card__icon--blue"><i className="fa-solid fa-calendar-check" /></span>
          <strong>{loading ? "—" : dashboard.lessonsToday}</strong><span>Aulas de hoje</span>
        </article>
        <article className="metric-card">
          <span className="metric-card__icon metric-card__icon--violet"><i className="fa-solid fa-pen-to-square" /></span>
          <strong>{loading ? "—" : dashboard.pendingCorrections}</strong><span>Para corrigir</span>
        </article>
        <article className="metric-card">
          <span className="metric-card__icon metric-card__icon--green"><i className="fa-solid fa-user-group" /></span>
          <strong>{loading ? "—" : dashboard.activeStudents}</strong><span>Alunos ativos</span>
        </article>
      </section>

      {error ? <p className="dashboard-error" role="alert">{error}</p> : null}

      <section className="dashboard-section">
        <div className="section-heading">
          <div><span className="section-heading__eyebrow">ACOMPANHAMENTO</span><h2>Próximas aulas</h2></div>
          <button type="button" onClick={() => onNavigate("Agenda")}>Abrir agenda <i className="fa-solid fa-arrow-right" /></button>
        </div>
        <div className="dashboard-card">
          {loading ? (
            <div className="dashboard-loading" role="status">Carregando suas próximas aulas...</div>
          ) : dashboard.upcoming.length === 0 ? (
            <EmptyState icon="fa-calendar-day" title="Nenhuma aula agendada" description="Cadastre uma turma e defina os encontros para visualizar sua agenda aqui." />
          ) : (
            <div className="session-list">
              {dashboard.upcoming.map((item) => (
                <article className="session-row" key={item.id}>
                  <span className="session-row__date">
                    <strong>{new Date(item.starts_at).toLocaleDateString("pt-BR", { day: "2-digit" })}</strong>
                    <small>{new Date(item.starts_at).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</small>
                  </span>
                  <span className="session-row__copy">
                    <strong>{item.class_name}</strong>
                    <small>{new Date(item.starts_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {item.duration_minutes} min</small>
                  </span>
                  {item.meet_url ? (
                    <a className="status-pill status-pill--active" href={item.meet_url} target="_blank" rel="noreferrer">Abrir Meet</a>
                  ) : <span className="status-pill">Agendada</span>}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="dashboard-columns">
        <section className="dashboard-section">
          <div className="section-heading"><div><span className="section-heading__eyebrow">ANTES DA AULA</span><h2>Preparações</h2></div>
            <button type="button" onClick={() => onNavigate("Atividades")}>Ver atividades <i className="fa-solid fa-arrow-right" /></button>
          </div>
          <div className="dashboard-card dashboard-card--compact">
            <EmptyState icon="fa-book-open" title="Preparações e atividades" description="Os materiais e as preparações aparecerão aqui conforme forem liberados para as turmas." />
          </div>
        </section>
        <section className="dashboard-section">
          <div className="section-heading"><div><span className="section-heading__eyebrow">ACOMPANHAMENTO</span><h2>Alunos</h2></div>
            <button type="button" onClick={() => onNavigate("Alunos")}>Ver alunos <i className="fa-solid fa-arrow-right" /></button>
          </div>
          <div className="dashboard-card dashboard-card--compact">
            <EmptyState icon="fa-users" title="Acompanhamento de alunos" description="Consulte os alunos ativos e seus vínculos na área de alunos." />
          </div>
        </section>
      </div>

      <section className="dashboard-section">
        <div className="section-heading"><div><span className="section-heading__eyebrow">ATALHOS</span><h2>Organize seu espaço</h2></div></div>
        <div className="quick-actions">
          <button type="button" onClick={() => onNavigate("Turmas")}><i className="fa-solid fa-chalkboard-user" /><span>Nova turma</span></button>
          <button type="button" onClick={() => onNavigate("Agenda")}><i className="fa-solid fa-calendar-plus" /><span>Agendar aula</span></button>
          <button type="button" onClick={() => onNavigate("Alunos")}><i className="fa-solid fa-user-plus" /><span>Ver alunos</span></button>
          <button type="button" onClick={() => onNavigate("Biblioteca")}><i className="fa-solid fa-book-open" /><span>Biblioteca</span></button>
        </div>
      </section>
    </div>
  );
}
