import { moreNavigation } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";
import { AppSettings } from "../../../../components/settings/AppSettings";

type MorePageProps = {
  userId: string;
  onSignOut: () => void;
  onNavigate: (page: AdminPage) => void;
};

export function MorePage({ userId, onSignOut, onNavigate }: MorePageProps) {
  return (
    <section className="feature-page more-page">
      <div className="more-grid more-page__list">
        {moreNavigation.map((item) => (
          <button className="more-card more-card--compact" type="button" key={item.page} onClick={() => onNavigate(item.page)}>
            <span className="more-card__icon"><i className={"fa-solid " + item.icon} aria-hidden="true" /></span>
            <span className="more-card__copy">
              <strong>{item.label}</strong>
              <small className="more-card__description">{item.description}</small>
            </span>
            <i className="fa-solid fa-chevron-right more-card__chevron" aria-hidden="true" />
          </button>
        ))}
      </div>
      <AppSettings userId={userId} onSignOut={onSignOut} placement="inline" showInlineHeading={false} />
    </section>
  );
}
