import type { ReactNode } from "react";
import { mobileNavigation } from "../../../app/navigation";
import type { AdminPage } from "../../../app/types";
import { NotificationCenter } from "../../../components/notifications/NotificationCenter";
import type { NotificationRow } from "../../../features/notifications/data";
import { MobileBrandHeader } from "../../../components/navigation/MobileBrandHeader";
import { MobileBottomNavigation } from "../../../components/navigation/MobileBottomNavigation";
import { VersionUpdateMonitor } from "../../../components/system/VersionUpdateMonitor";
import { useLanguage } from "../../../i18n/LanguageProvider";

type AdminAppShellProps = {
  userId: string;
  activePage: AdminPage;
  onNavigate: (page: AdminPage) => void;
  onNotificationSelect: (notification: NotificationRow) => void;
  children: ReactNode;
};

export function AdminAppShell({
  userId,
  activePage,
  onNavigate,
  onNotificationSelect,
  children,
}: AdminAppShellProps) {
  const { t } = useLanguage();
  const isMoreActive = activePage === "Mais" ||
    !mobileNavigation.some((item) => item.page === activePage);
  const headerCopy: Record<AdminPage, [string, string]> = {
    "Início": ["Buddy Class", "Seu espaço de inglês"],
    "Alunos": ["Alunos", "Cadastros e acompanhamento dos alunos."],
    "Turmas": ["Turmas", "Gerencie turmas e encontros."],
    "Atividades": ["Atividades", "Organize e acompanhe as atividades."],
    "Financeiro": ["Financeiro", "Mensalidades e pagamentos."],
    "Mais": ["Mais", "Outras ferramentas de gestão."],
    "Cursos e módulos": ["Cursos e módulos", "Organize os conteúdos do curso."],
    "Respostas dos alunos": ["Respostas", "Acompanhe e corrija as atividades dos alunos."],
    "Atividades cadastradas": ["Atividades", "Libere atividades para as turmas."],
    "Dados para recebimento": ["Financeiro", "Configure os dados para receber pagamentos."],
    "Sistema": ["Sistema", "Versão e configurações do aplicativo."],
  };

  return (
    <div className="mobile-shell mobile-shell--admin">
      <a className="skip-link" href="#main-content">{t("Pular para o conteúdo")}</a>
      <VersionUpdateMonitor />
      <MobileBrandHeader
        title={t(headerCopy[activePage][0])}
        subtitle={t(headerCopy[activePage][1])}
        onHome={() => onNavigate("Início")}
        actions={<NotificationCenter userId={userId} onSelect={onNotificationSelect} />}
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
