import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

type Page = "Início" | "Agenda" | "Alunos" | "Turmas" | "Atividades" | "Biblioteca" | "Financeiro" | "Mais";
type Profile = { id: string; full_name: string; role: "admin" | "student"; phone: string | null };
type StudentRow = { profile_id: string; account_status: string; entry_date: string; profile: { full_name: string; email: string; phone: string | null } | null };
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
function StudentsPage() {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) return;
      setLoading(true); setError("");
      const { data, error: queryError } = await supabase.from("student_profiles")
        .select("profile_id, account_status, entry_date, profile:profiles!student_profiles_profile_id_fkey(full_name,email,phone)")
        .order("entry_date", { ascending: false });
      if (!active) return;
      if (queryError) setError("Não foi possível carregar os alunos. Confira se as migrations foram aplicadas.");
      else setRows((data ?? []) as unknown as StudentRow[]);
      setLoading(false);
    }
    void load(); return () => { active = false; };
  }, []);
  return <div className="data-panel">
    <div className="data-toolbar"><div><h2>Seus alunos</h2><p>Contas individuais e situação de acesso.</p></div><span className="data-count">{rows.length}</span></div>
    {loading ? <p className="data-message">Carregando alunos...</p> : error ? <p className="data-error" role="alert">{error}</p> : rows.length === 0 ? <EmptyState icon="fa-users" title="Nenhum aluno cadastrado" text="As contas de aluno aparecerão aqui depois de serem criadas no Supabase Auth." /> :
      <div className="data-list">{rows.map(row => <article className="data-row" key={row.profile_id}><span className="avatar-initial">{(row.profile?.full_name ?? "A").slice(0,1).toUpperCase()}</span><div className="data-row-main"><b>{row.profile?.full_name ?? "Nome não informado"}</b><small>{row.profile?.email ?? "Sem e-mail"} · Desde {new Date(row.entry_date + "T12:00:00").toLocaleDateString("pt-BR")}</small></div><span className={row.account_status === "active" ? "status-pill status-active" : "status-pill"}>{row.account_status === "active" ? "Ativo" : row.account_status === "invited" ? "Convidado" : "Inativo"}</span></article>)}</div>}
    <p className="data-footnote">Por segurança, convites e criação de contas ainda precisam ser feitos pelo painel administrativo do Supabase. Não há cadastro público.</p>
  </div>;
}
function AgendaPage() {
  const [classes,setClasses]=useState<Array<{id:string;name:string;meet_url:string|null}>>([]);
  const [sessions,setSessions]=useState<Array<{id:string;class_id:string;starts_at:string;duration_minutes:number;meet_url:string|null;status:string}>>([]);
  const [classId,setClassId]=useState(""); const [startsAt,setStartsAt]=useState("");
  const [duration,setDuration]=useState("60"); const [meetUrl,setMeetUrl]=useState("");
  const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [error,setError]=useState("");
  async function load(){
    if(!supabase)return;
    setLoading(true);setError("");
    const [classResult,sessionResult]=await Promise.all([
      supabase.from("classes").select("id,name,meet_url").order("name"),
      supabase.from("class_sessions").select("id,class_id,starts_at,duration_minutes,meet_url,status").gte("starts_at",new Date(Date.now()-86400000).toISOString()).order("starts_at").limit(50)
    ]);
    if(classResult.error||sessionResult.error)setError("Não foi possível carregar a agenda. Verifique a conexão e as migrations.");
    else {const cs=(classResult.data??[]) as typeof classes;setClasses(cs);setSessions((sessionResult.data??[]) as typeof sessions);if(!classId&&cs[0])setClassId(cs[0].id);}
    setLoading(false);
  }
  useEffect(()=>{void load();},[]);
  async function createSession(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!classId)return;
    setSaving(true);setError("");
    const selected=classes.find(item=>item.id===classId);
    const {error:saveError}=await supabase.from("class_sessions").insert({class_id:classId,starts_at:new Date(startsAt).toISOString(),duration_minutes:Number(duration),timezone:"America/Sao_Paulo",meet_url:meetUrl.trim()||selected?.meet_url||null});
    setSaving(false);
    if(saveError){setError("Não foi possível agendar. Confira se sua conta é administradora e se a turma está cadastrada.");return;}
    setStartsAt("");setMeetUrl("");await load();
  }
  const className=(id:string)=>classes.find(item=>item.id===id)?.name??"Turma";
  return <div className="data-panel">
    <div className="data-toolbar"><div><h2>Agenda de aulas</h2><p>Agende encontros e organize os links do Meet.</p></div></div>
    <form className="data-form" onSubmit={createSession}><h3>Novo encontro</h3>
      <label htmlFor="session-class">Turma</label><select id="session-class" value={classId} onChange={e=>setClassId(e.target.value)} required><option value="">Selecione uma turma</option>{classes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
      <label htmlFor="session-date">Data e horário</label><input id="session-date" type="datetime-local" value={startsAt} onChange={e=>setStartsAt(e.target.value)} required/>
      <label htmlFor="session-duration">Duração</label><select id="session-duration" value={duration} onChange={e=>setDuration(e.target.value)}><option value="30">30 minutos</option><option value="45">45 minutos</option><option value="60">1 hora</option><option value="90">1h30</option><option value="120">2 horas</option></select>
      <label htmlFor="session-meet">Link do Meet (opcional)</label><input id="session-meet" type="url" value={meetUrl} onChange={e=>setMeetUrl(e.target.value)} placeholder="https://meet.google.com/..."/>
      <button type="submit" disabled={saving||!classes.length}>{saving?"Agendando...":"Agendar aula"}</button>
    </form>
    {error&&<p className="data-error" role="alert">{error}</p>}
    <h3 className="list-heading">Próximos encontros</h3>
    {loading?<p className="data-message">Carregando agenda...</p>:sessions.length===0?<EmptyState icon="fa-calendar-day" title="Nenhuma aula agendada" text="Crie um encontro no formulário acima."/>:
    <div className="data-list">{sessions.map(item=><article className="data-row" key={item.id}><span className="avatar-initial"><i className="fa-solid fa-calendar-day"/></span><div className="data-row-main"><b>{className(item.class_id)}</b><small>{new Date(item.starts_at).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})} · {item.duration_minutes} min{item.meet_url?" · Meet configurado":""}</small></div><span className="status-pill">{item.status==="canceled"?"Cancelada":item.status==="completed"?"Concluída":"Agendada"}</span></article>)}</div>}
  </div>;
}
function ClassesPage() {
  const [classes, setClasses] = useState<Array<{id:string;name:string;description:string|null;status:string;meet_url:string|null}>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [meetUrl, setMeetUrl] = useState("");
  const [status, setStatus] = useState("planned");
  async function load() {
    if (!supabase) return;
    setLoading(true);
    const {data,error:loadError}=await supabase.from("classes").select("id,name,description,status,meet_url").order("created_at",{ascending:false});
    if(loadError) setError("Não foi possível carregar as turmas. Verifique a conexão e as migrations.");
    else setClasses((data??[]) as typeof classes);
    setLoading(false);
  }
  useEffect(()=>{void load();},[]);
  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(!supabase) return;
    setSaving(true);setError("");
    const {error:saveError}=await supabase.from("classes").insert({name:name.trim(),description:description.trim()||null,meet_url:meetUrl.trim()||null,status});
    setSaving(false);
    if(saveError){setError("Não foi possível salvar a turma. Verifique se sua conta tem permissão de administrador.");return;}
    setName("");setDescription("");setMeetUrl("");setStatus("planned");await load();
  }
  return <div className="data-panel">
    <div className="data-toolbar"><div><h2>Turmas</h2><p>Grupos, links de aula e situação.</p></div><span className="data-count">{classes.length}</span></div>
    <form className="data-form" onSubmit={createClass}><h3>Nova turma</h3>
      <label htmlFor="class-name">Nome da turma</label><input id="class-name" value={name} onChange={e=>setName(e.target.value)} maxLength={120} required placeholder="Ex.: Inglês iniciante - noite"/>
      <label htmlFor="class-description">Descrição (opcional)</label><textarea id="class-description" value={description} onChange={e=>setDescription(e.target.value)} rows={2} placeholder="Objetivo ou observações"/>
      <label htmlFor="class-meet">Link do Google Meet (opcional)</label><input id="class-meet" type="url" value={meetUrl} onChange={e=>setMeetUrl(e.target.value)} placeholder="https://meet.google.com/..."/>
      <label htmlFor="class-status">Situação</label><select id="class-status" value={status} onChange={e=>setStatus(e.target.value)}><option value="planned">Planejada</option><option value="active">Ativa</option><option value="paused">Pausada</option><option value="ended">Encerrada</option></select>
      <button type="submit" disabled={saving}>{saving?"Salvando...":"Criar turma"}</button>
    </form>
    {error&&<p className="data-error" role="alert">{error}</p>}
    <h3 className="list-heading">Turmas cadastradas</h3>
    {loading?<p className="data-message">Carregando turmas...</p>:classes.length===0?<EmptyState icon="fa-chalkboard-user" title="Nenhuma turma criada" text="Crie a primeira turma usando o formulário acima."/>:
      <div className="data-list">{classes.map(item=><article className="data-row class-row" key={item.id}><span className="avatar-initial"><i className="fa-solid fa-chalkboard-user"/></span><div className="data-row-main"><b>{item.name}</b><small>{item.description||"Sem descrição"}{item.meet_url?" · Link de Meet configurado":""}</small></div><span className="status-pill">{item.status==="active"?"Ativa":item.status==="paused"?"Pausada":item.status==="ended"?"Encerrada":"Planejada"}</span></article>)}</div>}
  </div>;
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
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState("");
  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setAuthReady(true); } });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession); setProfile(null); setProfileError(""); setAuthReady(true);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (!supabase || !session) { setProfile(null); return; }
      const { data, error } = await supabase.from("profiles").select("id,full_name,role,phone").eq("id", session.user.id).maybeSingle();
      if (!active) return;
      if (error || !data) setProfileError("Não foi possível validar seu perfil. Peça ao administrador para conferir sua conta.");
      else setProfile(data as Profile);
    }
    void loadProfile(); return () => { active = false; };
  }, [session]);
  const content = useMemo(() => page === "Início" ? <Home go={setPage} name={session?.user.user_metadata?.full_name ?? ""} /> : <>
    <div className="page-intro"><h1>{pages[page].title}</h1><p>{pages[page].description}</p></div>
    {page === "Agenda" ? <AgendaPage /> : page === "Alunos" ? <StudentsPage /> : page === "Turmas" ? <ClassesPage /> : page === "Mais" ? <div className="menu-list">{(["Turmas", "Biblioteca", "Financeiro"] as Page[]).map(item => <button className="menu-link" key={item} onClick={() => setPage(item)}><span className="menu-icon"><i className={`fa-solid ${item === "Turmas" ? "fa-chalkboard-user" : item === "Biblioteca" ? "fa-book-open" : "fa-wallet"}`} /></span><span><b>{item}</b><small>{item === "Turmas" ? "Grupos e horários de aula" : item === "Biblioteca" ? "Módulos e unidades de inglês" : "Cobranças e pagamentos"}</small></span><i className="fa-solid fa-chevron-right menu-chevron" /></button>)}</div> : <div className="panel"><EmptyState icon={pages[page].icon} title={pages[page].empty} text={pages[page].detail} /></div>}
  </>, [page, session]);
  if (!authReady) return <div className="auth-loading">Carregando acesso...</div>;
  if (!session) return <Login onSignedIn={() => setPage("Início")} />;
  if (profileError) return <main className="auth-screen"><div className="auth-card"><h1>Acesso não validado</h1><p>{profileError}</p><button className="auth-logout" onClick={()=>supabase?.auth.signOut()}>Sair</button></div></main>;
  if (!profile) return <div className="auth-loading">Validando seu perfil...</div>;
  if (profile.role === "student") return <main className="auth-screen"><div className="auth-card"><img className="auth-mascot" src="/buddy-mascot.webp" alt=""/><h1>Olá, {profile.full_name}</h1><p>Sua área de aluno está sendo preparada. Entre em contato com seu professor para saber sobre suas aulas.</p><button className="auth-logout" onClick={()=>supabase?.auth.signOut()}>Sair da conta</button></div></main>;
  const displayName = profile.full_name || session.user.email || "Conta";
  return <div className="app-shell">
    <header className="app-header"><div className="brand"><img className="brand-mascot" src="/buddy-mascot.webp" alt="" /><div className="brand-copy"><strong>Buddy Class</strong></div></div><div className="account-area"><span>{displayName}</span><button className="header-action" aria-label="Sair da conta" onClick={() => supabase?.auth.signOut()}><i className="fa-solid fa-arrow-right-from-bracket" /></button></div></header>
    <main className="page-content" id="main-content">{content}</main>
    <nav className="bottom-nav" aria-label="Navegação principal">{navigation.map(item => <button key={item.label} className={page === item.label ? "nav-btn active" : "nav-btn"} aria-current={page === item.label ? "page" : undefined} onClick={() => setPage(item.label)}><i className={`fa-solid ${item.icon}`} /><span>{item.label}</span></button>)}</nav>
  </div>;
}
