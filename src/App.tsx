import { useMemo, useState } from "react";

type Page = "Início" | "Agenda" | "Alunos" | "Atividades" | "Mais";

const navigation: { label: Page; icon: string }[] = [
  { label: "Início", icon: "⌂" },
  { label: "Agenda", icon: "▦" },
  { label: "Alunos", icon: "◎" },
  { label: "Atividades", icon: "✎" },
  { label: "Mais", icon: "•••" },
];

function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><div className="empty-symbol">✦</div><h3>{title}</h3><p>{description}</p></div>;
}

function Dashboard() {
  return <>
    <section className="welcome">
      <div className="welcome-text"><p className="eyebrow">VISÃO GERAL</p><h2>Organize suas aulas.<br /><em>Acompanhe cada evolução.</em></h2><p className="welcome-copy">Sua rotina de ensino, em um só lugar.</p></div>
      <div className="buddy" aria-label="Mascote Buddy ilustrativo"><span className="buddy-eye left" /><span className="buddy-eye right" /><span className="buddy-smile" /></div>
    </section>
    <div className="section-heading"><div><p className="eyebrow">ACOMPANHAMENTO</p><h3>Resumo da sua rotina</h3></div><span className="muted">Sem dados conectados</span></div>
    <div className="stat-grid">
      <article className="stat-card"><span className="stat-icon">◷</span><p>Aulas hoje</p><strong>—</strong><small>Será exibido após conectar o banco</small></article>
      <article className="stat-card"><span className="stat-icon">✎</span><p>Preparações</p><strong>—</strong><small>Atividades aguardando acompanhamento</small></article>
      <article className="stat-card"><span className="stat-icon">◎</span><p>Alunos ativos</p><strong>—</strong><small>Alunos com matrícula ativa</small></article>
    </div>
    <div className="notice"><span>i</span><p><strong>Ambiente inicial.</strong> A interface está pronta para a próxima etapa. Nenhum dado de aluno é fictício ou está sendo apresentado como real.</p></div>
  </>;
}

function Agenda() {
  return <><PageHeading eyebrow="ROTINA" title="Agenda de aulas" description="Visualize aulas, horários, links e alterações das turmas." /><EmptyState title="Agenda ainda não conectada" description="As aulas aparecerão aqui depois da configuração do Supabase e do cadastro das turmas." /></>;
}

function Students() {
  return <><PageHeading eyebrow="GESTÃO" title="Alunos" description="Cadastre alunos, acompanhe matrículas e consulte o histórico individual." /><div className="toolbar"><input aria-label="Buscar aluno" placeholder="Buscar aluno por nome ou e-mail" disabled /><button disabled>＋ Novo aluno</button></div><EmptyState title="Nenhum aluno cadastrado" description="O cadastro será habilitado quando autenticação, permissões e tabelas estiverem configuradas." /></>;
}

function Activities() {
  return <><PageHeading eyebrow="ENSINO" title="Atividades" description="Acompanhe preparações, respostas e correções dos alunos." /><div className="tabs"><span className="selected">Pendentes</span><span>Em andamento</span><span>Aguardando correção</span><span>Corrigidas</span></div><EmptyState title="Sem atividades para mostrar" description="As atividades serão listadas aqui conforme forem liberadas para as turmas." /></>;
}

function More() {
  return <><PageHeading eyebrow="CONFIGURAÇÕES" title="Mais" description="Acesse as áreas complementares do Buddy Class." /><div className="more-grid">
    <article><span>▤</span><h3>Preparações</h3><p>Materiais e tarefas antes das aulas.</p></article>
    <article><span>▣</span><h3>Turmas</h3><p>Organização de alunos, conteúdo e encontros.</p></article>
    <article><span>＄</span><h3>Financeiro</h3><p>Cobranças e pagamentos registrados manualmente.</p></article>
    <article><span>♧</span><h3>Notificações</h3><p>Avisos internos para professor e aluno.</p></article>
    <article><span>⚙</span><h3>Configurações</h3><p>Preferências e dados do ambiente.</p></article>
    <article><span>⌁</span><h3>Saúde do sistema</h3><p>Uso do banco e limites do plano gratuito.</p></article>
  </div></>;
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="page-heading"><p className="eyebrow">{eyebrow}</p><h2>{title}</h2><p>{description}</p></div>;
}

export default function App() {
  const [page, setPage] = useState<Page>("Início");
  const content = useMemo(() => {
    switch (page) {
      case "Agenda": return <Agenda />;
      case "Alunos": return <Students />;
      case "Atividades": return <Activities />;
      case "Mais": return <More />;
      default: return <Dashboard />;
    }
  }, [page]);

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">B</div><div><p className="eyebrow">PLATAFORMA DE ENSINO</p><h1>Buddy Class</h1></div></div>
      <nav aria-label="Navegação principal">{navigation.map(item => <button key={item.label} onClick={() => setPage(item.label)} className={page === item.label ? "nav-item active" : "nav-item"} aria-current={page === item.label ? "page" : undefined}><span className="nav-icon">{item.icon}</span>{item.label}</button>)}</nav>
      <div className="sidebar-footer"><span className="avatar">P</span><div><strong>Professor</strong><small>Área administrativa</small></div><span className="footer-menu">•••</span></div>
    </aside>
    <section className="workspace">
      <header className="topbar"><div><span className="eyebrow">BUDDY CLASS</span><p className="date-line">Seu espaço de ensino</p></div><span className="status-pill"><span /> Ambiente inicial</span></header>
      {content}
      <footer>Buddy Class <span>•</span> Fundação do produto em desenvolvimento</footer>
    </section>
    <nav className="mobile-nav" aria-label="Navegação móvel">{navigation.map(item => <button key={item.label} onClick={() => setPage(item.label)} className={page === item.label ? "active" : ""}><span>{item.icon}</span>{item.label}</button>)}</nav>
  </main>;
}
