import { useLanguage } from "../../i18n/LanguageProvider";

type NavigationItem = {
  page: string;
  label: string;
  icon: string;
};

type MobileBottomNavigationProps = {
  items: readonly NavigationItem[];
  activePage: string;
  onNavigate: (page: string) => void;
};

export function MobileBottomNavigation({
  items,
  activePage,
  onNavigate,
}: MobileBottomNavigationProps) {
  const { t } = useLanguage();
  return (
    <nav
      className="mobile-bottom-nav"
      aria-label={t("Navegação principal")}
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
            <span>{t(item.label)}</span>
          </button>
        );
      })}

    </nav>
  );
}
