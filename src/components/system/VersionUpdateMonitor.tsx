import { useEffect, useState } from "react";
import { Modal } from "../ui/Modal";
import {
  currentBuildInfo,
  fetchLatestBuildInfo,
  formatBuildDate,
  hasNewerBuild,
  type AppBuildInfo,
} from "../../features/system/buildInfo";

export function VersionUpdateMonitor() {
  const [availableBuild, setAvailableBuild] = useState<AppBuildInfo | null>(null);
  const [dismissedCommit, setDismissedCommit] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    // Uma única consulta ao abrir a área autenticada, tanto para admin
    // quanto para aluno. Não há polling, timer ou listener de visibilidade;
    // a fonte é um arquivo estático, nunca uma consulta ao banco de dados.
    void fetchLatestBuildInfo().then((latest) => {
      if (active && hasNewerBuild(latest)) {
        setAvailableBuild(latest);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  if (!availableBuild || dismissedCommit === availableBuild.commitSha) return null;

  return (
    <Modal
      title="Nova versão disponível"
      description="Uma atualização do Buddy Class foi publicada. Atualize a página para carregar a versão mais recente."
      eyebrow="ATUALIZAÇÃO DO SISTEMA"
      icon="fa-cloud-arrow-down"
      tone="primary"
      closeOnBackdrop={false}
      onClose={() => setDismissedCommit(availableBuild.commitSha)}
      className="system-version-update-modal"
      footer={
        <>
          <button
            type="button"
            className="ui-button ui-button--secondary"
            onClick={() => setDismissedCommit(availableBuild.commitSha)}
          >
            Depois
          </button>
          <button
            type="button"
            className="ui-button ui-button--primary"
            onClick={() => window.location.reload()}
          >
            <i className="fa-solid fa-rotate" aria-hidden="true"/> Atualizar agora
          </button>
        </>
      }
    >
      <div className="system-version-modal__meta">
        <span><strong>Versão:</strong> v{availableBuild.version}</span>
        <span><strong>Commit:</strong> {availableBuild.shortCommit}</span>
        <span><strong>Último commit:</strong> {formatBuildDate(availableBuild.commitDate)}</span>
      </div>
      <p className="system-version-card__status">
        Sua versão atual é v{currentBuildInfo.version} · {currentBuildInfo.shortCommit}.
        A atualização não será instalada até você atualizar a página.
      </p>
    </Modal>
  );
}
