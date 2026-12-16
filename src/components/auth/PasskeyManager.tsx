import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

type PasskeyRecord = {
  id: string;
  friendly_name?: string | null;
  created_at: string;
  last_used_at?: string | null;
};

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

  async function loadPasskeys() {
    if (!supabase) {
      setError("O acesso ao Supabase não está configurado.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data, error: listError } = await supabase.auth.passkey.list();
      if (listError) throw listError;
      setPasskeys((data ?? []) as PasskeyRecord[]);
    } catch (cause) {
      const issue = cause as { code?: string; message?: string };
      setError(passkeyErrorMessage(issue));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPasskeys();
  }, []);

  async function registerPasskey() {
    if (!supabase || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: registerError } = await supabase.auth.registerPasskey();
      if (registerError) throw registerError;
      setNotice("Passkey cadastrada. Este aparelho agora pode ser usado para entrar com a biometria ou PIN de desbloqueio.");
      await loadPasskeys();
      if (!data?.id) setNotice("Cadastro concluído. A passkey poderá ser usada na próxima entrada.");
    } catch (cause) {
      const issue = cause as { code?: string; message?: string };
      if (issue.code === "passkey_disabled") {
        setError("Habilite Passkeys em Authentication → Passkeys no painel do Supabase antes de cadastrar.");
      } else if (issue.code === "webauthn_credential_exists") {
        setError("Este aparelho já possui uma passkey cadastrada para esta conta.");
      } else {
        setError("Não foi possível cadastrar a passkey. Verifique o suporte do navegador e tente novamente.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function removePasskey(passkeyId: string) {
    if (!supabase || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { error: deleteError } = await supabase.auth.passkey.delete({ passkeyId });
      if (deleteError) throw deleteError;
      setNotice("Passkey removida desta conta.");
      await loadPasskeys();
    } catch {
      setError("Não foi possível remover esta passkey.");
    } finally {
      setSaving(false);
    }
  }

  const supported = typeof window !== "undefined" && window.isSecureContext && "PublicKeyCredential" in window;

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
      {error ? <p className="inline-error" role="alert">{error}</p> : null}
      {notice ? <p className="passkey-manager__notice" role="status">{notice}</p> : null}
      <button type="button" className="ui-button ui-button--secondary passkey-manager__action" onClick={()=>void registerPasskey()} disabled={!supported||saving}>
        <i className={"fa-solid "+(saving?"fa-circle-notch fa-spin":"fa-fingerprint")} aria-hidden="true"/>
        {saving?"Aguardando aparelho...":passkeys.length?"Cadastrar outro aparelho":"Ativar biometria neste aparelho"}
      </button>
    </section>
  );
}
