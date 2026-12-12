import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

type Page = "Início" | "Agenda" | "Alunos" | "Turmas" | "Atividades" | "Biblioteca" | "Financeiro" | "Mais";
const navigation: { label: Page; icon: string }[] = [
  { label: "Início", icon: "fa-house" }, { label: "Agenda", icon: "fa-calendar-days" },
  { label: "Alunos", icon: "fa-users" }, { label: "Atividades", icon: "fa-book-open" },
  { label: "Mais", icon: "fa-ellipsis" },
];
const pages: Record<Exclude<Page, "Início">, { title: string; description: string; icon: string; empty: string; detail: string }> = {
  Agenda: { title: "Agenda", description: "Acompanhe seus encontros e horários.", icon: "fa-calendar-days", empty: "Sua agenda começa aqui", detail: "Quando você cadastrar suas turmas e horários, os próximos encontros aparecerão aqui." },
  Alunos: { title: "Alunos", description: "Gerencie estudantes e matrículas.", icon: "fa-users", empty: "Nenhum aluno cadastrado", detail: "Cadastre seus estudantes para organizar acessos, turmas e acompanhamento." },
  Turmas: { title: "Turmas", description: "Organize grupos, encontros e conteúdos.", icon: "fa-chalkboard-user", empty: "Crie sua primeira turma", detail: "Cada turma terá seus estudantes, agenda e sequência de aprendizagem." },
  Atividades: { title: "Atividades", description: "Preparações, respostas e correções.", icon: "fa-book-open", empty: "Nenhuma atividade por enquanto", detail: "As atividades serão exibidas aqui quando forem criadas e liberadas." },
  Biblioteca: { title: "Biblioteca", description: "Seu material pedagógico de inglês.", icon: "fa-book", empty: "Sua biblioteca está vazia", detail: "Organize módulos e unidades para reutilizar o conteúdo entre turmas." },
  Financeiro: { title: "Financeiro", description: "Acompanhe cobranças e pagamentos.", icon: "fa-wallet", empty: "Nenhuma cobrança registrada", detail: "Os lançamentos serão configurados individualmente para cada estudante." },
  Mais: { title: "Mais opções", description: "Outras áreas de gestão do Buddy Class.", icon: "fa-grid-2", empty: "Acesse outras áreas", detail: "Escolha uma área para continuar." },
};
function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
  return <div className="empty-state"><span className="empty-icon"><i className={`fa-solid ${icon}`} /></span><h3>{title}</h3><p>{text}</p></div>;
}
function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setError("");
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (authError) setError(authError.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : "Não foi possível entrar. Verifique os dados e tente novamente.");
    else onSignedIn();
  }
  return <main className="auth-screen">
    <div className="auth-card">
      <img className="auth-mascot" src="/buddy-mascot.webp" alt="" />
      <h1>Bem-vindo ao Buddy Class</h1>
      <p>Entre para acessar sua área de aulas.</p>
      {!isSupabaseConfigured ? <div className="auth-notice"><b>Configuração necessária</b><span>O acesso ainda não está conectado ao Supabase. Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de publicação para ativar o login.</span></div> :
      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="login-email">E-mail</label>
        <input id="login-email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required />
        <label htmlFor="login-password">Senha</label>
        <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required />
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "Entrando..." : "Entrar"}</button>
        <small>O acesso é criado pelo administrador. Não há cadastro público.</small>
      </form>}
    </div>
  </main>;
}
function Home({ go, name }: { go: (page: Page) => void; name: string }) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia!" : hour < 18 ? "Boa tarde!" : "Boa noite!";
  return <>
    <section className="hero"><div className="hero-copy"><h1>{greeting}</h1><p>{name ? `${name}, organize suas aulas de inglês e acompanhe a evolução dos seus alunos.` : "Organize suas aulas de inglês e acompanhe a evolução dos seus alunos."}</p></div><div className="hero-art" aria-hidden="true"><img className="hero-mascot mascot-float" src="/buddy-mascot.webp" alt="" /></div></section>
    <section className="section metric-section" aria-label="Resumo do dia"><div className="metric-grid">
      <article className="metric-card"><span className="metric-icon blue"><i className="fa-solid fa-calendar-check" /></span><strong>—</strong><span>Aulas de hoje</span></article>
      <article className="metric-card"><span className="metric-icon violet"><i className="fa-solid fa-pen-to-square" /></span><strong>—</strong><span>Para corrigir</span></article>
      <article className="metric-card"><span className="metric-icon green"><i className="fa-solid fa-user-group" /></span><strong>—</strong><span>Alunos ativos</span></article>
    </div></section>
    <section className="dashboard-section"><div className="dashboard-heading"><h2>Próximas aulas</h2><button onClick={() => go("Agenda")}>Agenda <i className="fa-solid fa-arrow-right" /></button></div><div className="dashboard-card"><EmptyState icon="fa-calendar-day" title="Nenhuma aula agendada" text="Cadastre uma turma e defina os encontros para visualizar sua agenda aqui." /></div></section>
    <section className="dashboard-section"><div className="dashboard-heading"><h2>Preparações</h2><button onClick={() => go("Atividades")}>Ver atividades <i className="fa-solid fa-arrow-right" /></button></div><div className="dashboard-card compact-card"><EmptyState icon="fa-book-open" title="Nenhuma preparação pendente" text="As preparações dos alunos aparecerão aqui." /></div></section>
    <section className="dashboard-section"><div className="dashboard-heading"><h2>Atividades para corrigir</h2></div><div className="dashboard-card compact-card"><EmptyState icon="fa-pen-to-square" title="Tudo em dia" text="Quando os alunos enviarem respostas, você poderá revisar aqui." /></div></section>
    <section className="quick-actions" aria-label="Ações rápidas">
      <button onClick={() => go("Alunos")}><i className="fa-solid fa-user-plus" /><span>Novo aluno</span></button><button onClick={() => go("Turmas")}><i className="fa-solid fa-chalkboard-user" /><span>Nova turma</span></button><button onClick={() => go("Biblioteca")}><i className="fa-solid fa-book-open" /><span>Biblioteca</span></button><button onClick={() => go("Financeiro")}><i className="fa-solid fa-wallet" /><span>Financeiro</span></button>
    </section>
  </>;
}
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [page, setPage] = useState<Page>("Início");
  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setAuthReady(true); } });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession); setAuthReady(true);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);
  const content = useMemo(() => page === "Início" ? <Home go={setPage} name={session?.user.user_metadata?.full_name ?? ""} /> : <>
    <div className="page-intro"><h1>{pages[page].title}</h1><p>{pages[page].description}</p></div>
    {page === "Mais" ? <div className="menu-list">{(["Turmas", "Biblioteca", "Financeiro"] as Page[]).map(item => <button className="menu-link" key={item} onClick={() => setPage(item)}><span className="menu-icon"><i className={`fa-solid ${item === "Turmas" ? "fa-chalkboard-user" : item === "Biblioteca" ? "fa-book-open" : "fa-wallet"}`} /></span><span><b>{item}</b><small>{item === "Turmas" ? "Grupos e horários de aula" : item === "Biblioteca" ? "Módulos e unidades de inglês" : "Cobranças e pagamentos"}</small></span><i className="fa-solid fa-chevron-right menu-chevron" /></button>)}</div> : <div className="panel"><EmptyState icon={pages[page].icon} title={pages[page].empty} text={pages[page].detail} /></div>}
  </>, [page, session]);
  if (!authReady) return <div className="auth-loading">Carregando acesso...</div>;
  if (!session) return <Login onSignedIn={() => setPage("Início")} />;
  const displayName = session.user.user_metadata?.full_name || session.user.email || "Conta";
  return <div className="app-shell">
    <header className="app-header"><div className="brand"><img className="brand-mascot" src="/buddy-mascot.webp" alt="" /><div className="brand-copy"><strong>Buddy Class</strong></div></div><div className="account-area"><span>{displayName}</span><button className="header-action" aria-label="Sair da conta" onClick={() => supabase?.auth.signOut()}><i className="fa-solid fa-arrow-right-from-bracket" /></button></div></header>
    <main className="page-content" id="main-content">{content}</main>
    <nav className="bottom-nav" aria-label="Navegação principal">{navigation.map(item => <button key={item.label} className={page === item.label ? "nav-btn active" : "nav-btn"} aria-current={page === item.label ? "page" : undefined} onClick={() => setPage(item.label)}><i className={`fa-solid ${item.icon}`} /><span>{item.label}</span></button>)}</nav>
  </div>;
}
