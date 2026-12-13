import "../styles/mobile.css";
import type { ReactNode } from "react";
import { mobileNavigation } from "../../../app/navigation";
import type { AdminPage } from "../../../app/types";
import { BuddyMascot3D } from "../../../components/mascot/BuddyMascot3D";

type MobileAppShellProps = {
  activePage: AdminPage;
  displayName: string;
  onNavigate: (page: AdminPage) => void;
  onSignOut: () => void;
  children: ReactNode;
};

export function MobileAppShell({
  activePage,
  displayName,
  onNavigate,
  onSignOut,
  children,
}: MobileAppShellProps) {
  const isMoreActive = activePage === "Mais" ||
    !mobileNavigation.some((item) => item.page === activePage);

  return (
    <div className="mobile-shell">
      <header className="mobile-shell__header">
        <button className="mobile-shell__brand" type="button" onClick={() => onNavigate("Início")}>
          <BuddyMascot3D size="small" interactive={false} />
          <span className="mobile-shell__brand-copy">
            <strong>Buddy Class</strong>
            <small>Seu espaço de inglês</small>
          </span>
        </button>
        <div className="mobile-shell__account">
          <span title={displayName}>{displayName}</span>
          <button className="icon-button" type="button" onClick={onSignOut} aria-label="Sair da conta">
            <i className="fa-solid fa-arrow-right-from-bracket" />
          </button>
        </div>
      </header>

      <main className="mobile-shell__content" id="main-content">
        {children}
      </main>

      <nav className="mobile-bottom-nav" aria-label="Navegação principal">
        {mobileNavigation.map((item) => {
          const active = item.page === "Mais" ? isMoreActive : activePage === item.page;
          return (
            <button
              className={active ? "mobile-bottom-nav__item is-active" : "mobile-bottom-nav__item"}
              key={item.page}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onNavigate(item.page)}
            >
              <i className={`fa-solid ${item.icon}`} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
