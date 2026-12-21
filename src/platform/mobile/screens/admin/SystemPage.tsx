import { SystemVersionCard } from "../../../../components/settings/SystemVersionCard";

export function SystemPage() {
  return (
    <section className="feature-page system-version-page">
      <header className="page-heading system-version-page__heading">
        <span className="section-heading__eyebrow">CONFIGURAÇÕES</span>
        <h1>Sistema</h1>
        <p>Informações da versão instalada e atualizações do Buddy Class.</p>
      </header>
      <SystemVersionCard />
    </section>
  );
}
