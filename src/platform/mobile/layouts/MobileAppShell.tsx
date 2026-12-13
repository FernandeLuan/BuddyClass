import { useEffect, useRef, useState, type ReactNode } from "react";
import { mobileNavigation } from "../../../app/navigation";
import type { AdminPage } from "../../../app/types";
import { BuddyMascot } from "../../../components/mascot/BuddyMascot";
import { NotificationCenter } from "../../../components/notifications/NotificationCenter";
import { useFeedback } from "../../../components/feedback/FeedbackProvider";

type MobileAppShellProps = {
  activePage: AdminPage;
  onNavigate: (page: AdminPage) => void;
  onSignOut: () => void;
  children: ReactNode;
};

export function MobileAppShell({
  activePage,
  onNavigate,
  onSignOut,
  children,
}: MobileAppShellProps) {
  const [isCompact, setIsCompact] = useState(false);
  const lastScrollY = useRef(0);
  const { confirm } = useFeedback();

  async function confirmSignOut() {
    const accepted = await confirm({
      title: "Sair do Buddy Class?",
      description: "Sua sessão será encerrada neste dispositivo. Você poderá entrar novamente com sua conta.",
      confirmLabel: "Sair da conta",
      tone: "danger",
      icon: "fa-arrow-right-from-bracket",
    });
    if (accepted) onSignOut();
  }

  useEffect(() => {
    lastScrollY.current = window.scrollY;

    const handleScroll = () => {
      const currentY = Math.max(window.scrollY, document.documentElement.scrollTop);
      const delta = currentY - lastScrollY.current;

      if (currentY <= 28) {
        setIsCompact(false);
      } else if (delta > 3) {
        setIsCompact(true);
      } else if (delta < -7) {
        setIsCompact(false);
      }

      lastScrollY.current = currentY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const isMoreActive = activePage === "Mais" ||
    !mobileNavigation.some((item) => item.page === activePage);

  return (
    <div className="mobile-shell">
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      <header className="mobile-shell__header">
        <button className="mobile-shell__brand" type="button" onClick={() => onNavigate("Início")}>
          <BuddyMascot size="small" decorative />
          <span className="mobile-shell__brand-copy">
            <strong>Buddy Class</strong>
            <small>Seu espaço de inglês</small>
          </span>
        </button>
        <div className="mobile-shell__account">
          <NotificationCenter />
        </div>
      </header>

      <main className="mobile-shell__content" id="main-content">
        {children}
      </main>

      <nav className={isCompact ? "mobile-bottom-nav is-compact" : "mobile-bottom-nav"} aria-label="Navegação principal">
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
        <button
          className="mobile-bottom-nav__item mobile-bottom-nav__item--signout"
          type="button"
          onClick={() => void confirmSignOut()}
        >
          <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
          <span>Sair</span>
        </button>
      </nav>
    </div>
  );
}
