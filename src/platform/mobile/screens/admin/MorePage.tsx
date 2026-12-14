import { moreNavigation } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";

type MorePageProps = {
  onNavigate: (page: AdminPage) => void;
};

export function MorePage({ onNavigate }: MorePageProps) {
  return (
    <section className="feature-page">
      <div className="more-grid activity-hub-grid">
        {moreNavigation.map((item) => (
          <button className="more-card" type="button" key={item.page} onClick={() => onNavigate(item.page)}>
            <span className="more-card__icon"><i className={"fa-solid " + item.icon} /></span>
            <span className="more-card__copy">
              {item.eyebrow ? <small className="more-card__eyebrow">{item.eyebrow}</small> : null}
              <strong>{item.label}</strong>
              <small className="more-card__description">{item.description}</small>
            </span>
            <i className="fa-solid fa-chevron-right more-card__chevron" />
          </button>
        ))}
      </div>
    </section>
  );
}
