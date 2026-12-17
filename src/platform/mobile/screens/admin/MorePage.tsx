import { useState, type ReactNode } from "react";
import { moreNavigation } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";
import { AppSettings, AppSettingsSignOut } from "../../../../components/settings/AppSettings";
import { useLanguage } from "../../../../i18n/LanguageProvider";

type MorePageProps = {
  userId: string;
  onSignOut: () => void;
  renderExpandedContent: (page: AdminPage, onCollapse: () => void) => ReactNode;
};

export function MorePage({ userId, onSignOut, renderExpandedContent }: MorePageProps) {
  const [expandedPage, setExpandedPage] = useState<AdminPage | null>(null);
  const { t } = useLanguage();

  return (
    <section className="feature-page more-page">
      <div className="more-page__scroll">
        <div className="more-page__list">
          {moreNavigation.map((item) => {
            const isExpanded = expandedPage === item.page;
            const panelId = "more-panel-" + item.page.toLowerCase().replace(/[^a-z0-9]+/g, "-");
            return (
              <details className="more-page__item" key={item.page} open={isExpanded}>
                <summary
                  className="more-card more-card--compact more-page__summary"
                  aria-controls={panelId}
                  aria-expanded={isExpanded}
                  onClick={(event) => {
                    event.preventDefault();
                    setExpandedPage((current) => current === item.page ? null : item.page);
                  }}
                >
                  <span className="more-card__icon"><i className={"fa-solid " + item.icon} aria-hidden="true" /></span>
                  <span className="more-card__copy">
                    <strong>{t(item.label)}</strong>
                    <small className="more-card__description">{t(item.description ?? "")}</small>
                  </span>
                  <i className={"fa-solid fa-chevron-down more-card__chevron" + (isExpanded ? " is-expanded" : "")} aria-hidden="true" />
                </summary>
                {isExpanded ? (
                  <div className="more-page__expanded" id={panelId}>
                    {renderExpandedContent(item.page, () => setExpandedPage(null))}
                  </div>
                ) : null}
              </details>
            );
          })}
        </div>
        <AppSettings userId={userId} onSignOut={onSignOut} placement="inline" showInlineHeading={false} showSignOut={false} />
        <div className="more-page__signout">
          <AppSettingsSignOut onSignOut={onSignOut} />
        </div>
      </div>
    </section>
  );
}
