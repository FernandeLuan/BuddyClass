import { useMemo, useState } from "react";

type Page = "Início" | "Agenda" | "Alunos" | "Turmas" | "Atividades" | "Biblioteca" | "Financeiro" | "Mais";
const navigation: { label: Page; icon: string }[] = [
  { label: "Início", icon: "fa-house" },
  { label: "Agenda", icon: "fa-calendar-days" },
  { label: "Alunos", icon: "fa-users" },
  { label: "Atividades", icon: "fa-book-open" },
  { label: "Mais", icon: "fa-grid-2" },
];
const pages: Record<Exclude<Page, "Início">, { eyebrow: string; title: string; description: string; icon: string; empty: string; detail: string }> = {
  Agenda: { eyebrow: "ROTINA", title: "Agenda", description: "Acompanhe seus encontros e horários.", icon: "fa-calendar-days", empty: "Sua agenda começa aqui", detail: "Quando você cadastrar suas turmas e horários, os próximos encontros aparecerão aqui." },
  Alunos: { eyebrow: "ENSINO", title: "Alunos", description: "Gerencie estudantes e matrículas.", icon: "fa-users", empty: "Nenhum aluno cadastrado", detail: "Cadastre seus estudantes para organizar acessos, turmas e acompanhamento." },
  Turmas: { eyebrow: "ENSINO", title: "Turmas", description: "Organize grupos, encontros e conteúdos.", icon: "fa-chalkboard-user", empty: "Crie sua primeira turma", detail: "Cada turma terá seus estudantes, agenda e sequência de aprendizagem." },
  Atividades: { eyebrow: "APRENDIZAGEM", title: "Atividades", description: "Preparações, respostas e correções.", icon: "fa-book-open", empty: "Nenhuma atividade por enquanto", detail: "As atividades serão exibidas aqui quando forem criadas e liberadas." },
  Biblioteca: { eyebrow: "CONTEÚDO", title: "Biblioteca", description: "Seu material pedagógico de inglês.", icon: "fa-book", empty: "Sua biblioteca está vazia", detail: "Organize módulos e unidades para reutilizar o conteúdo entre turmas." },
  Financeiro: { eyebrow: "GESTÃO", title: "Financeiro", description: "Acompanhe cobranças e pagamentos.", icon: "fa-wallet", empty: "Nenhuma cobrança registrada", detail: "Os lançamentos serão configurados individualmente para cada estudante." },
  Mais: { eyebrow: "ESPAÇO DE TRABALHO", title: "Mais opções", description: "Outras áreas de gestão do Buddy Class.", icon: "fa-grid-2", empty: "Acesse outras áreas", detail: "Escolha uma área para continuar." },
};
function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
  return <div className="empty-state"><span className="empty-icon"><i className={`fa-solid ${icon}`} /></span><h3>{title}</h3><p>{text}</p></div>;
}
function Home({ go }: { go: (page: Page) => void }) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  return <>
    <section className="hero">
      <div className="hero-copy">
        <span className="hero-kicker">SEU ESPAÇO DE ENSINO</span>
        <h1>{greeting}!</h1>
        <p>Organize suas aulas de inglês e acompanhe a evolução dos seus alunos.</p>
        <button className="btn btn-light" onClick={() => go("Agenda")}>Ver minha agenda <i className="fa-solid fa-arrow-right" /></button>
      </div>
        <img className="hero-mascot" src="/buddy-mascot.webp" alt="" />
    </section>
    <section className="section">
      <div className="section-head"><div><span className="eyebrow">VISÃO GERAL</span><h2>Seu resumo</h2></div><span className="section-note">Dados não conectados</span></div>
      <div className="metric-grid">
        <article className="metric-card"><span className="metric-icon blue"><i className="fa-solid fa-calendar-check" /></span><strong>—</strong><span>Aulas de hoje</span></article>
        <article className="metric-card"><span className="metric-icon violet"><i className="fa-solid fa-pen-to-square" /></span><strong>—</strong><span>Para corrigir</span></article>
        <article className="metric-card"><span className="metric-icon green"><i className="fa-solid fa-user-group" /></span><strong>—</strong><span>Alunos ativos</span></article>
      </div>
    </section>
    <section className="section">
      <div className="section-head"><div><span className="eyebrow">ROTINA</span><h2>Próximas aulas</h2></div><button className="text-action" onClick={() => go("Agenda")}>Ver agenda <i className="fa-solid fa-arrow-right" /></button></div>
      <div className="panel"><EmptyState icon="fa-calendar-day" title="Nenhuma aula agendada" text="Cadastre uma turma e defina os encontros para visualizar sua rotina por aqui." /></div>
    </section>
    <section className="section">
      <div className="section-head"><div><span className="eyebrow">ATALHOS</span><h2>Acesso rápido</h2></div></div>
      <div className="quick-grid">
        <button className="quick-link" onClick={() => go("Alunos")}><span><i className="fa-solid fa-user-plus" /></span><b>Novo aluno</b><i className="fa-solid fa-chevron-right arrow" /></button>
        <button className="quick-link" onClick={() => go("Turmas")}><span><i className="fa-solid fa-chalkboard-user" /></span><b>Nova turma</b><i className="fa-solid fa-chevron-right arrow" /></button>
        <button className="quick-link" onClick={() => go("Biblioteca")}><span><i className="fa-solid fa-book-open" /></span><b>Biblioteca</b><i className="fa-solid fa-chevron-right arrow" /></button>
      </div>
    </section>
  </>;
}
export default function App() {
  const [page, setPage] = useState<Page>("Início");
  const content = useMemo(() => page === "Início" ? <Home go={setPage} /> : <>
    <div className="page-intro"><span className="eyebrow">{pages[page].eyebrow}</span><h1>{pages[page].title}</h1><p>{pages[page].description}</p></div>
    {page === "Mais" ? <div className="menu-list">
      {(["Turmas", "Biblioteca", "Financeiro"] as Page[]).map((item) => <button className="menu-link" key={item} onClick={() => setPage(item)}><span className="menu-icon"><i className={`fa-solid ${item === "Turmas" ? "fa-chalkboard-user" : item === "Biblioteca" ? "fa-book-open" : "fa-wallet"}`} /></span><span><b>{item}</b><small>{item === "Turmas" ? "Grupos e horários de aula" : item === "Biblioteca" ? "Módulos e unidades de inglês" : "Cobranças e pagamentos"}</small></span><i className="fa-solid fa-chevron-right menu-chevron" /></button>)}
    </div> : <div className="panel"><EmptyState icon={pages[page].icon} title={pages[page].empty} text={pages[page].detail} /></div>}
  </>, [page]);
  return <div className="app-shell">
    <header className="app-header"><div className="brand"><img className="brand-mascot" src="/buddy-mascot.webp" alt="Mascote Buddy" /><div className="brand-copy"><strong>Buddy Class</strong><span>Seu espaço de ensino</span></div></div><button className="header-action" aria-label="Perfil do professor"><i className="fa-regular fa-user" /></button></header>
    <main className="page-content">{content}<footer>Buddy Class <span>·</span> Inglês com organização e propósito</footer></main>
    <nav className="bottom-nav" aria-label="Navegação principal">{navigation.map(item => <button key={item.label} className={page === item.label ? "nav-btn active" : "nav-btn"} onClick={() => setPage(item.label)}><i className={`fa-solid ${item.icon}`} /><span>{item.label}</span></button>)}</nav>
  </div>;
}
