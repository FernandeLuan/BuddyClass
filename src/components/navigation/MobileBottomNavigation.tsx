import { useEffect, useRef, useState } from "react";
import { useFeedback } from "../feedback/FeedbackProvider";

type NavigationItem = {
  page: string;
  label: string;
  icon: string;
};

type MobileBottomNavigationProps = {
  items: readonly NavigationItem[];
  activePage: string;
  onNavigate: (page: string) => void;
  onSignOut: () => void;
};

export function MobileBottomNavigation({
  items,
  activePage,
  onNavigate,
  onSignOut,
}: MobileBottomNavigationProps) {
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
      if (currentY <= 28) setIsCompact(false);
      else if (delta > 3) setIsCompact(true);
      else if (delta < -7) setIsCompact(false);
      lastScrollY.current = currentY;
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <nav
      className={isCompact ? "mobile-bottom-nav is-compact" : "mobile-bottom-nav"}
      aria-label="Navegação principal"
      style={{ gridTemplateColumns: "repeat(" + (items.length + 1) + ", minmax(0, 1fr))" }}
    >
      {items.map((item) => {
        const active = activePage === item.page;
        return (
          <button
            className={active ? "mobile-bottom-nav__item is-active" : "mobile-bottom-nav__item"}
            key={item.page}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => onNavigate(item.page)}
          >
            <i className={"fa-solid " + item.icon} aria-hidden="true" />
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
  );
}
