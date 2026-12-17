import { useEffect, useState } from "react";
import {
  deleteCurrentPasskey,
  listCurrentPasskeys,
  registerCurrentPasskey,
  type PasskeyRecord,
} from "../../features/auth/passkeys";

function passkeyErrorMessage(error: { code?: string; message?: string }) {
  if (error.code === "passkey_disabled") {
    return "A autenticação por passkey ainda não foi habilitada no projeto Supabase.";
  }
  if (error.code === "not_supported" || /not supported|unsupported/i.test(error.message ?? "")) {
    return "Este navegador não oferece suporte a passkeys.";
  }
  return "Não foi possível carregar as credenciais deste aparelho.";
}

export function PasskeyManager() {
  const [passkeys, setPasskeys] = useState<PasskeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [configurationRequired, setConfigurationRequired] = useState(false);
  const supported = typeof window !== "undefined" && window.isSecureContext && "PublicKeyCredential" in window;

  async function loadPasskeys() {
    if (!supported) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setPasskeys(await listCurrentPasskeys());
      setConfigurationRequired(false);
    } catch (cause) {
      const issue = cause as { code?: string; message?: string; name?: string };
      if (issue.code === "passkey_disabled") {
        setConfigurationRequired(true);
      } else {
        setConfigurationRequired(false);
        setError(passkeyErrorMessage(issue));
      }
      setPasskeys([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPasskeys();
  }, []);

  async function registerPasskey() {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await registerCurrentPasskey();
      setNotice("Passkey cadastrada. Este aparelho agora pode ser usado para entrar com a biometria ou PIN de desbloqueio.");
      await loadPasskeys();
    } catch (cause) {
      const issue = cause as { code?: string; message?: string; name?: string };
      if (issue.code === "passkey_disabled") {
        setConfigurationRequired(true);
        setError("");
      } else if (issue.code === "webauthn_credential_exists") {
        setError("Este aparelho já possui uma passkey cadastrada para esta conta.");
      } else if (issue.code === "webauthn_verification_failed") {
        setError("O Supabase não validou a passkey. Confira o RP ID e a origem em Authentication → Passkeys.");
      } else if (issue.name === "NotAllowedError") {
        setError("O cadastro foi cancelado ou expirou. Toque novamente e conclua a confirmação no iPhone.");
      } else {
        setError("Não foi possível cadastrar a passkey. Verifique o suporte do navegador e tente novamente.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function removePasskey(passkeyId: string) {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await deleteCurrentPasskey(passkeyId);
      setNotice("Passkey removida desta conta.");
      await loadPasskeys();
    } catch {
      setError("Não foi possível remover esta passkey.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="passkey-manager" aria-labelledby="passkey-manager-title">
      <div className="passkey-manager__heading">
        <span className="passkey-manager__icon" aria-hidden="true"><i className="fa-solid fa-fingerprint"/></span>
        <div>
          <h2 id="passkey-manager-title">Acesso por biometria</h2>
          <p>Use Face ID, Touch ID, biometria ou PIN do aparelho para entrar sem digitar a senha.</p>
        </div>
      </div>
      <p className="passkey-manager__privacy">A biometria fica no aparelho. O Buddy Class recebe apenas a confirmação criptográfica da passkey — nunca sua digital ou imagem facial.</p>
      {!supported ? <p className="inline-error">Este navegador precisa de HTTPS e suporte a WebAuthn para cadastrar uma passkey.</p> : null}
      {loading ? <p className="passkey-manager__status">Verificando passkeys cadastradas...</p> : null}
      {!loading && !error && passkeys.length ? (
        <div className="passkey-manager__list">
          {passkeys.map(passkey=>(
            <div className="passkey-manager__item" key={passkey.id}>
              <span><i className="fa-solid fa-key" aria-hidden="true"/></span>
              <div><strong>{passkey.friendly_name||"Este aparelho"}</strong><small>Cadastrada em {new Date(passkey.created_at).toLocaleDateString("pt-BR")}</small></div>
              <button type="button" onClick={()=>void removePasskey(passkey.id)} disabled={saving} aria-label="Remover passkey"><i className="fa-solid fa-trash" aria-hidden="true"/></button>
            </div>
          ))}
        </div>
      ) : null}
      {configurationRequired ? (
        <div className="passkey-manager__setup" role="status">
          <strong>Ativação necessária no Supabase</strong>
          <p>O Supabase ainda está recusando passkeys porque a autenticação por passkey está desativada no projeto. Ative a opção <b>Enable Passkey authentication</b> e salve estes dados:</p>
          <dl>
            <div><dt>Relying Party Display Name</dt><dd>Buddy Class</dd></div>
            <div><dt>Relying Party ID</dt><dd>buddyclass.luan-fernande2001.workers.dev</dd></div>
            <div><dt>Relying Party Origins</dt><dd>https://buddyclass.luan-fernande2001.workers.dev</dd></div>
          </dl>
          <a href="https://supabase.com/dashboard/project/nbtyuqpuwxlqzjmemgcf/auth/passkeys" target="_blank" rel="noreferrer">
            Abrir configuração de Passkeys no Supabase
            <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"/>
          </a>
          <small>Depois de salvar, volte ao Buddy Class e toque em “Ativar biometria neste aparelho” novamente. Não é necessário cadastrar uma nova senha.</small>
        </div>
      ) : null}
      {error ? <p className="inline-error" role="alert">{error}</p> : null}
      {notice ? <p className="passkey-manager__notice" role="status">{notice}</p> : null}
      <button type="button" className="ui-button ui-button--secondary passkey-manager__action" onClick={()=>void registerPasskey()} disabled={!supported||saving}>
        <i className={"fa-solid "+(saving?"fa-circle-notch fa-spin":"fa-fingerprint")} aria-hidden="true"/>
        {saving?"Aguardando aparelho...":passkeys.length?"Cadastrar outro aparelho":"Ativar biometria neste aparelho"}
      </button>
    </section>
  );
}
