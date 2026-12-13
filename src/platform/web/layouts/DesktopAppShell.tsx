import "../styles/web.css";
import type { ReactNode } from "react";
import { desktopNavigation } from "../../../app/navigation";
import type { AdminPage } from "../../../app/types";
import { BuddyMascot3D } from "../../../components/mascot/BuddyMascot3D";

type DesktopAppShellProps = {
  activePage: AdminPage;
  displayName: string;
  onNavigate: (page: AdminPage) => void;
  onSignOut: () => void;
  children: ReactNode;
};

export function DesktopAppShell({
  activePage,
  displayName,
  onNavigate,
  onSignOut,
  children,
}: DesktopAppShellProps) {
  return (
    <div className="desktop-shell">
      <aside className="desktop-sidebar" aria-label="Menu principal">
        <button className="desktop-sidebar__brand" type="button" onClick={() => onNavigate("Início")}>
          <BuddyMascot3D size="small" interactive={false} />
          <span>
            <strong>Buddy Class</strong>
            <small>English learning space</small>
          </span>
        </button>

        <span className="desktop-sidebar__eyebrow">ESPAÇO DO PROFESSOR</span>
        <nav className="desktop-sidebar__nav">
          {desktopNavigation.map((item) => {
            const active = activePage === item.page;
            return (
              <button
                className={active ? "desktop-sidebar__link is-active" : "desktop-sidebar__link"}
                key={item.page}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(item.page)}
              >
                <i className={`fa-solid ${item.icon}`} aria-hidden="true" />
                <span>{item.label}</span>
                {active ? <span className="desktop-sidebar__indicator" /> : null}
              </button>
            );
          })}
        </nav>

        <div className="desktop-sidebar__footer">
          <div className="desktop-sidebar__profile">
            <span className="desktop-sidebar__avatar" aria-hidden="true">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="desktop-sidebar__profile-copy">
              <strong>{displayName}</strong>
              <small>Professor</small>
            </span>
          </div>
          <button className="desktop-sidebar__signout" type="button" onClick={onSignOut}>
            <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>

      <div className="desktop-shell__main">
        <header className="desktop-topbar">
          <div>
            <span className="desktop-topbar__eyebrow">BUDDY CLASS / PROFESSOR</span>
            <strong>{activePage === "Mais" ? "Mais opções" : activePage}</strong>
          </div>
          <div className="desktop-topbar__actions">
            <span className="desktop-topbar__status"><i /> Ambiente privado</span>
            <span className="desktop-topbar__account" title={displayName}>{displayName}</span>
            <button className="icon-button" type="button" onClick={onSignOut} aria-label="Sair da conta">
              <i className="fa-solid fa-arrow-right-from-bracket" />
            </button>
          </div>
        </header>
        <main className="desktop-shell__content" id="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
