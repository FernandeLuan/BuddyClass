import type { ReactNode } from "react";
import { BuddyMascot } from "../mascot/BuddyMascot";
import { useLanguage } from "../../i18n/LanguageProvider";

type MobileBrandHeaderProps = {
  onHome: () => void;
  actions?: ReactNode;
};

export function MobileBrandHeader({ onHome, actions }: MobileBrandHeaderProps) {
  const { t } = useLanguage();
  return (
    <header className="mobile-shell__header">
      <button
        className="mobile-shell__brand"
        type="button"
        onClick={onHome}
        aria-label={t("Ir para o início do Buddy Class")}
      >
        <BuddyMascot size="small" decorative />
        <span className="mobile-shell__brand-copy">
          <strong>Buddy Class</strong>
          <small>{t("Seu espaço de inglês")}</small>
        </span>
      </button>
      {actions ? <div className="mobile-shell__account">{actions}</div> : null}
    </header>
  );
}
