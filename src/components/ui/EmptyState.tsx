import { useLanguage } from "../../i18n/LanguageProvider";

type EmptyStateProps = {
  icon: string;
  title: string;
  description: string;
};

export function EmptyState({ icon, title, description }: EmptyStateProps) {
  const { t } = useLanguage();
  return (
    <section className="empty-state" aria-label={t(title)}>
      <span className="empty-state__icon" aria-hidden="true">
        <i className={`fa-solid ${icon}`} />
      </span>
      <h2>{t(title)}</h2>
      <p>{t(description)}</p>
    </section>
  );
}
