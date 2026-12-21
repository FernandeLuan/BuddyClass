import { BuddyMascot } from "../mascot/BuddyMascot";
import { useLanguage } from "../../i18n/LanguageProvider";

type AppBootstrapProps = {
  title?: string;
  message?: string;
  compact?: boolean;
};

export function AppBootstrap({ title, message, compact = false }: AppBootstrapProps) {
  const { t } = useLanguage();

  return (
    <div className={"app-bootstrap" + (compact ? " app-bootstrap--compact" : "")} role="status" aria-live="polite" aria-busy="true">
      <section className="app-bootstrap__surface">
        <div className="app-bootstrap__mascot" aria-hidden="true">
          <BuddyMascot size="small" decorative />
        </div>
        <strong>{title ?? t("Preparando seu espaço...")}</strong>
        <p>{message ?? t("Estamos carregando suas informações.")}</p>
        <div className="app-bootstrap__skeleton" aria-hidden="true">
          <span className="app-bootstrap__skeleton-line app-bootstrap__skeleton-line--wide" />
          <span className="app-bootstrap__skeleton-line app-bootstrap__skeleton-line--short" />
          <span className="app-bootstrap__skeleton-progress"><i /></span>
        </div>
      </section>
    </div>
  );
}
