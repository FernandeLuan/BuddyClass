import type { ReactNode } from "react";
import { mobileNavigation } from "../../../app/navigation";
import type { AdminPage } from "../../../app/types";
import { NotificationCenter } from "../../../components/notifications/NotificationCenter";
import type { NotificationRow } from "../../../features/notifications/data";
import { MobileBrandHeader } from "../../../components/navigation/MobileBrandHeader";
import { MobileBottomNavigation } from "../../../components/navigation/MobileBottomNavigation";
import { VersionUpdateMonitor } from "../../../components/system/VersionUpdateMonitor";
import { AppSettings } from "../../../components/settings/AppSettings";

type AdminAppShellProps = {
  userId: string;
  activePage: AdminPage;
  onNavigate: (page: AdminPage) => void;
  onSignOut: () => void;
  onNotificationSelect: (notification: NotificationRow) => void;
  children: ReactNode;
};

export function AdminAppShell({
  userId,
  activePage,
  onNavigate,
  onSignOut,
  onNotificationSelect,
  children,
}: AdminAppShellProps) {
  const isMoreActive = activePage === "Mais" ||
    !mobileNavigation.some((item) => item.page === activePage);

  return (
    <div className="mobile-shell mobile-shell--admin">
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      <VersionUpdateMonitor />
      <MobileBrandHeader
        onHome={() => onNavigate("Início")}
        actions={<><NotificationCenter userId={userId} onSelect={onNotificationSelect} /><AppSettings userId={userId} onSignOut={onSignOut} /></>}
      />
      <main className="mobile-shell__content" id="main-content">
        {children}
      </main>
      <MobileBottomNavigation
        items={mobileNavigation}
        activePage={isMoreActive ? "Mais" : activePage}
        onNavigate={(page) => onNavigate(page as AdminPage)}
      />
    </div>
  );
}
