import { BuddyMascot3D } from "../../../../components/mascot/BuddyMascot3D";
import { EmptyState } from "../../../../components/ui/EmptyState";
import type { AdminPage } from "../../../../app/types";

type HomePageProps = {
  displayName: string;
  onNavigate: (page: AdminPage) => void;
};

export function HomePage({ displayName, onNavigate }: HomePageProps) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const firstName = displayName.trim().split(/\s+/)[0] || "professor";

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

      <section className="dashboard-metrics" aria-label="Resumo do dia">
        <article className="metric-card">
          <span className="metric-card__icon metric-card__icon--blue"><i className="fa-solid fa-calendar-check" /></span>
          <strong>—</strong><span>Aulas de hoje</span>
        </article>
        <article className="metric-card">
          <span className="metric-card__icon metric-card__icon--violet"><i className="fa-solid fa-pen-to-square" /></span>
          <strong>—</strong><span>Para corrigir</span>
        </article>
        <article className="metric-card">
          <span className="metric-card__icon metric-card__icon--green"><i className="fa-solid fa-user-group" /></span>
          <strong>—</strong><span>Alunos ativos</span>
        </article>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <div><span className="section-heading__eyebrow">ACOMPANHAMENTO</span><h2>Próximas aulas</h2></div>
          <button type="button" onClick={() => onNavigate("Agenda")}>Abrir agenda <i className="fa-solid fa-arrow-right" /></button>
        </div>
        <div className="dashboard-card">
          <EmptyState icon="fa-calendar-day" title="Nenhuma aula agendada" description="Cadastre uma turma e defina os encontros para visualizar sua agenda aqui." />
        </div>
      </section>

      <div className="dashboard-columns">
        <section className="dashboard-section">
          <div className="section-heading"><div><span className="section-heading__eyebrow">ANTES DA AULA</span><h2>Preparações</h2></div>
            <button type="button" onClick={() => onNavigate("Atividades")}>Ver atividades <i className="fa-solid fa-arrow-right" /></button>
          </div>
          <div className="dashboard-card dashboard-card--compact">
            <EmptyState icon="fa-book-open" title="Nenhuma preparação pendente" description="As preparações dos alunos aparecerão aqui." />
          </div>
        </section>
        <section className="dashboard-section">
          <div className="section-heading"><div><span className="section-heading__eyebrow">REVISÃO</span><h2>Para corrigir</h2></div>
            <button type="button" onClick={() => onNavigate("Atividades")}>Abrir <i className="fa-solid fa-arrow-right" /></button>
          </div>
          <div className="dashboard-card dashboard-card--compact">
            <EmptyState icon="fa-pen-to-square" title="Tudo em dia" description="As respostas enviadas pelos alunos ficarão disponíveis para correção." />
          </div>
        </section>
      </div>

      <section className="quick-actions">
        <button type="button" onClick={() => onNavigate("Alunos")}><i className="fa-solid fa-user-plus" /><span>Novo aluno</span></button>
        <button type="button" onClick={() => onNavigate("Turmas")}><i className="fa-solid fa-chalkboard-user" /><span>Nova turma</span></button>
        <button type="button" onClick={() => onNavigate("Biblioteca")}><i className="fa-solid fa-book-open" /><span>Biblioteca</span></button>
        <button type="button" onClick={() => onNavigate("Financeiro")}><i className="fa-solid fa-wallet" /><span>Financeiro</span></button>
      </section>
    </div>
  );
}
