const navigation = ["Início", "Agenda", "Alunos", "Atividades", "Mais"];

export default function App() {
  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-mark">B</div>
        <div>
          <p className="eyebrow">PLATAFORMA DE ENSINO</p>
          <h1>Buddy Class</h1>
        </div>
        <nav aria-label="Navegação principal">
          {navigation.map((item, index) => (
            <button className={index === 0 ? "nav-item active" : "nav-item"} key={item}>
              <span className="nav-dot" />
              {item}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="avatar">L</span>
          <div><strong>Professor</strong><small>Área administrativa</small></div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div><span className="eyebrow">SEGUNDA-FEIRA</span><p className="date-line">Seu espaço de ensino</p></div>
          <span className="status-pill"><span /> Ambiente inicial</span>
        </header>

        <section className="welcome">
          <div>
            <p className="eyebrow">VISÃO GERAL</p>
            <h2>Organize suas aulas.<br /><em>Acompanhe cada evolução.</em></h2>
            <p className="welcome-copy">Sua rotina de ensino, em um só lugar.</p>
          </div>
          <div className="buddy" aria-label="Mascote Buddy ilustrativo">
            <span className="buddy-eye left" /><span className="buddy-eye right" /><span className="buddy-smile" />
          </div>
        </section>

        <div className="section-heading"><div><p className="eyebrow">ACOMPANHAMENTO</p><h3>Resumo da sua rotina</h3></div><span className="muted">Dados demonstrativos</span></div>
        <div className="stat-grid">
          <article className="stat-card"><span className="stat-icon">◷</span><p>Aulas hoje</p><strong>—</strong><small>Conecte seu ambiente para carregar dados</small></article>
          <article className="stat-card"><span className="stat-icon">✎</span><p>Preparações</p><strong>—</strong><small>Atividades aguardando acompanhamento</small></article>
          <article className="stat-card"><span className="stat-icon">◎</span><p>Alunos ativos</p><strong>—</strong><small>Alunos com matrícula ativa</small></article>
        </div>
        <section className="empty-panel"><div className="empty-icon">✦</div><div><h3>Seu Buddy Class está começando</h3><p>Esta é a estrutura visual inicial. Os dados reais só aparecerão depois da configuração segura do Supabase.</p></div></section>
        <footer>Buddy Class <span>•</span> Fundação do produto em desenvolvimento</footer>
      </section>
    </main>
  );
}
