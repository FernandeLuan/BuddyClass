import { useState } from "react";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { PasskeyManager } from "../../../../components/auth/PasskeyManager";
import { currentBuildInfo, fetchLatestBuildInfo, formatBuildDate, hasNewerBuild } from "../../../../features/system/buildInfo";

export function SystemPage() {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState("");
  const [updateAvailable, setUpdateAvailable] = useState(false);

  async function checkVersion() {
    if (checking) return;
    setChecking(true);
    setStatus("");
    try {
      const latest = await fetchLatestBuildInfo();
      if (!latest) {
        setStatus("Não foi possível consultar a versão publicada. Verifique sua conexão e tente novamente.");
        setUpdateAvailable(false);
      } else if (currentBuildInfo.commitSha === "unknown" || latest.commitSha === "unknown") {
        setUpdateAvailable(false);
        setStatus("Não foi possível comparar os commits deste ambiente. Gere a aplicação pelo processo normal de build para disponibilizar os metadados.");
      } else if (hasNewerBuild(latest)) {
        setUpdateAvailable(true);
        setStatus("Uma nova versão está disponível. Atualize a página para utilizá-la.");
      } else {
        setUpdateAvailable(false);
        setStatus("Você já está usando a versão mais recente disponível.");
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="feature-page system-version-page">
      <header className="page-heading">
        <span className="section-heading__eyebrow">CONFIGURAÇÕES</span>
        <PageTitle title="Sistema" />
        <p>Informações da versão instalada e atualizações do Buddy Class.</p>
      </header>

      <article className="system-version-card">
        <div className="system-version-card__heading">
          <span className="system-version-card__icon" aria-hidden="true">
            <i className="fa-solid fa-laptop-code"/>
          </span>
          <span className="system-version-card__heading-copy">
            <strong>Buddy Class</strong>
            <small>Informações desta instalação</small>
          </span>
        </div>

        <div className="system-version-card__version">
          <span>
            <small>Versão instalada</small>
            <br/>
            <strong>v{currentBuildInfo.version}</strong>
          </span>
          <i className="fa-solid fa-circle-check" aria-hidden="true"/>
        </div>

        <dl className="system-version-card__details">
          <div className="system-version-card__detail">
            <dt>Último commit</dt>
            <dd>{formatBuildDate(currentBuildInfo.commitDate)}</dd>
          </div>
          <div className="system-version-card__detail">
            <dt>Identificação do commit</dt>
            <dd className="system-version-card__hash">
              <i className="fa-brands fa-github" aria-hidden="true"/>
              {currentBuildInfo.shortCommit}
            </dd>
          </div>
          <div className="system-version-card__detail system-version-card__message">
            <dt>Descrição da última alteração</dt>
            <dd>{currentBuildInfo.commitMessage || "Não disponível"}</dd>
          </div>
          <div className="system-version-card__detail">
            <dt>Build gerado em</dt>
            <dd>{formatBuildDate(currentBuildInfo.builtAt)}</dd>
          </div>
        </dl>

        {updateAvailable ? (
          <div className="system-update-notice" role="status">
            <strong>Nova versão encontrada</strong>
            <p>O Buddy Class recebeu uma atualização. Recarregue a página para carregar os arquivos mais recentes.</p>
            <button type="button" className="ui-button ui-button--primary" onClick={() => window.location.reload()}>
              <i className="fa-solid fa-rotate" aria-hidden="true"/> Atualizar agora
            </button>
          </div>
        ) : null}

        {status ? (
          <p className={"system-version-card__status"+(updateAvailable?" is-update":" is-current")} role="status">
            {status}
          </p>
        ) : null}

        <div className="system-version-card__actions">
          <button type="button" className="ui-button ui-button--secondary" onClick={() => void checkVersion()} disabled={checking}>
            <i className={"fa-solid "+(checking?"fa-circle-notch fa-spin":"fa-rotate")} aria-hidden="true"/>
            {checking?"Verificando...":"Verificar atualização"}
          </button>
        </div>
      </article>
      <PasskeyManager />
    </section>
  );
}
