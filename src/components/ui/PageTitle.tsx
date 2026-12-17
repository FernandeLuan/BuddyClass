import type { ReactNode } from "react";
import { useLanguage } from "../../i18n/LanguageProvider";

type PageTitleProps = {
  title: string;
  count?: number;
  countLabel?: string;
  action?: ReactNode;
};

/** Consistent, compact page heading without repetitive breadcrumb copy. */
export function PageTitle({ title, count, countLabel = "registros", action }: PageTitleProps) {
  const { t } = useLanguage();
  return (
    <header className="page-title">
      <h1>{t(title)}</h1>
      <div className="page-title__actions">
        {count !== undefined ? (
          <span className="page-count" aria-label={`${count} ${t(countLabel)}`}>{count}</span>
        ) : null}
        {action}
      </div>
    </header>
  );
}
