import type { ReactNode } from "react";
import { studentNavigation } from "../../../app/navigation";
import type { StudentPage } from "../../../app/types";
import { MobileBrandHeader } from "../../../components/navigation/MobileBrandHeader";
import { MobileBottomNavigation } from "../../../components/navigation/MobileBottomNavigation";
import { NotificationCenter } from "../../../components/notifications/NotificationCenter";
import type { NotificationRow } from "../../../features/notifications/data";
import { AppSettings } from "../../../components/settings/AppSettings";
import { VersionUpdateMonitor } from "../../../components/system/VersionUpdateMonitor";
import { useLanguage } from "../../../i18n/LanguageProvider";

type StudentAppShellProps = {
  userId: string;
  activePage: StudentPage;
  onNavigate: (page: StudentPage) => void;
  onSignOut: () => void;
  onNotificationSelect: (notification: NotificationRow) => void;
  children: ReactNode;
};

export function StudentAppShell({
  userId,
  activePage,
  onNavigate,
  onSignOut,
  onNotificationSelect,
  children,
}: StudentAppShellProps) {
  const { t } = useLanguage();
  const headerCopy = {
    "Início": ["Buddy Class", "Seu espaço de inglês"],
    "Turma": ["Turma", "Veja seus encontros e colegas."],
    "Atividades": ["Atividades", "Pratique inglês e acompanhe sua evolução."],
    "Financeiro": ["Financeiro", "Mensalidades e pagamentos."],
  }[activePage];
  return (
    <div className="mobile-shell mobile-shell--student">
      <VersionUpdateMonitor />
      <a className="skip-link" href="#main-content">{t("Pular para o conteúdo")}</a>
      <MobileBrandHeader
        title={t(headerCopy[0])}
        subtitle={t(headerCopy[1])}
        onHome={() => onNavigate("Início")}
        actions={<><NotificationCenter userId={userId} onSelect={onNotificationSelect}/><AppSettings userId={userId} onSignOut={onSignOut}/></>}
      />
      <main className="mobile-shell__content" id="main-content">
        {children}
      </main>
      <MobileBottomNavigation
        items={studentNavigation}
        activePage={activePage}
        onNavigate={(page) => onNavigate(page as StudentPage)}
      />
    </div>
  );
}
