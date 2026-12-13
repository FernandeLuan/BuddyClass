import { moreNavigation } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";

export function MorePage({ onNavigate }: { onNavigate: (page: AdminPage) => void }) {
  return (
    <section className="feature-page">
      <div className="page-heading"><div><span className="section-heading__eyebrow">ATALHOS</span><h1>Mais opções</h1><p>Outras áreas de gestão do Buddy Class.</p></div></div>
      <div className="more-grid">
        {moreNavigation.map((item) => (
          <button className="more-card" type="button" key={item.page} onClick={() => onNavigate(item.page)}>
            <span className="more-card__icon"><i className={`fa-solid ${item.icon}`} /></span>
            <span><strong>{item.label}</strong><small>{item.page === "Turmas" ? "Grupos e encontros de aula" : item.page === "Biblioteca" ? "Conteúdos e unidades de inglês" : "Cobranças e pagamentos"}</small></span>
            <i className="fa-solid fa-chevron-right more-card__chevron" />
          </button>
        ))}
      </div>
    </section>
  );
}
