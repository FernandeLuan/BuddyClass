import type { ReactNode } from "react";
import { studentNavigation } from "../../../app/navigation";
import type { StudentPage } from "../../../app/types";
import { MobileBrandHeader } from "../../../components/navigation/MobileBrandHeader";
import { MobileBottomNavigation } from "../../../components/navigation/MobileBottomNavigation";

type StudentAppShellProps = {
  activePage: StudentPage;
  onNavigate: (page: StudentPage) => void;
  onSignOut: () => void;
  children: ReactNode;
};

export function StudentAppShell({
  activePage,
  onNavigate,
  onSignOut,
  children,
}: StudentAppShellProps) {
  return (
    <div className="mobile-shell mobile-shell--student">
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      <MobileBrandHeader onHome={() => onNavigate("Início")} />
      <main className="mobile-shell__content" id="main-content">
        {children}
      </main>
      <MobileBottomNavigation
        items={studentNavigation}
        activePage={activePage}
        onNavigate={(page) => onNavigate(page as StudentPage)}
        onSignOut={onSignOut}
      />
    </div>
  );
}
