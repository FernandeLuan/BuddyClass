import { moreNavigation } from "../../../../app/navigation";
import type { AdminPage } from "../../../../app/types";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";

type MorePageProps = {
  onNavigate: (page: AdminPage) => void;
  onSignOut: () => void;
};

export function MorePage({ onNavigate, onSignOut }: MorePageProps) {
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

  return (
    <section className="feature-page">
      <PageTitle title="Mais" />
      <div className="more-grid">
        {moreNavigation.map((item) => (
          <button className="more-card" type="button" key={item.page} onClick={() => onNavigate(item.page)}>
            <span className="more-card__icon"><i className={"fa-solid " + item.icon} /></span>
            <span><strong>{item.label}</strong><small>{item.page === "Turmas" ? "Grupos e encontros de aula" : "Cobranças e pagamentos"}</small></span>
            <i className="fa-solid fa-chevron-right more-card__chevron" />
          </button>
        ))}
      </div>
      <section className="more-account-panel">
        <div>
          <strong>Sessão da conta</strong>
          <small>Encerre seu acesso neste dispositivo.</small>
        </div>
        <button type="button" className="more-signout-button" onClick={() => void confirmSignOut()}>
          <i className="fa-solid fa-arrow-right-from-bracket" />
          Sair da conta
        </button>
      </section>
    </section>
  );
}
