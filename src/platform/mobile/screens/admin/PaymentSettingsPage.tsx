import { useEffect, useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { getPaymentSettings, savePaymentSettings, type PaymentSettingsData } from "../../../../features/finance/data";
import { PageTitle } from "../../../../components/ui/PageTitle";

type PaymentSettingsDraft = {
  recipient_name: string;
  recipient_document: string;
  pix_key: string;
  pix_key_type: string;
  bank_name: string;
  bank_code: string;
  bank_branch: string;
  bank_account: string;
  bank_account_digit: string;
  bank_account_type: string;
  payment_instructions: string;
};

const emptyPaymentDraft: PaymentSettingsDraft = {
  recipient_name: "", recipient_document: "", pix_key: "", pix_key_type: "",
  bank_name: "", bank_code: "", bank_branch: "", bank_account: "",
  bank_account_digit: "", bank_account_type: "", payment_instructions: "",
};

type PaymentSettingsPageProps = { onBack: () => void };

export function PaymentSettingsPage({ onBack }: PaymentSettingsPageProps) {
  const { data, isLoading, error, refetch } = useCachedQuery<PaymentSettingsData>(
    "admin:finance:settings",
    getPaymentSettings,
    30_000,
  );
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<PaymentSettingsDraft>(emptyPaymentDraft);
  const { notify } = useFeedback();

  useEffect(() => {
    const settings = data?.paymentSettings;
    if (!settings) return;
    setDraft({
      recipient_name: settings.recipient_name ?? "",
      recipient_document: settings.recipient_document ?? "",
      pix_key: settings.pix_key ?? "",
      pix_key_type: settings.pix_key_type ?? "",
      bank_name: settings.bank_name ?? "",
      bank_code: settings.bank_code ?? "",
      bank_branch: settings.bank_branch ?? "",
      bank_account: settings.bank_account ?? "",
      bank_account_digit: settings.bank_account_digit ?? "",
      bank_account_type: settings.bank_account_type ?? "",
      payment_instructions: settings.payment_instructions ?? "",
    });
  }, [data?.paymentSettings]);

  function updateDraft(field: keyof PaymentSettingsDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!draft.pix_key.trim() && !draft.bank_account.trim()) {
      notify("Informe uma chave Pix ou uma conta bancária para disponibilizar os dados aos alunos.", "warning");
      return;
    }
    setSaving(true);
    try {
      await savePaymentSettings({
        recipient_name: draft.recipient_name.trim() || null,
        recipient_document: draft.recipient_document.trim() || null,
        pix_key: draft.pix_key.trim() || null,
        pix_key_type: draft.pix_key_type || null,
        bank_name: draft.bank_name.trim() || null,
        bank_code: draft.bank_code.trim() || null,
        bank_branch: draft.bank_branch.trim() || null,
        bank_account: draft.bank_account.trim() || null,
        bank_account_digit: draft.bank_account_digit.trim() || null,
        bank_account_type: draft.bank_account_type || null,
        payment_instructions: draft.payment_instructions.trim() || null,
      });
      invalidateCachedQueries("admin:finance:settings");
      invalidateCachedQueries("admin:finance");
      await refetch();
      setEditing(false);
      notify("Dados para recebimento atualizados. Os alunos ativos já podem consultá-los.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Dados para recebimento", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  const settings = data?.paymentSettings;
  const bankName = settings?.bank_name
    ?.replace(/\\s*-\\s*Instituição de Pagamento\\s*$/i, "")
    .trim();
  const hasSettings = Boolean(settings && (
    settings.pix_key || settings.bank_name || settings.bank_account || settings.payment_instructions
  ));

  return (
    <section className="feature-page directory-page payment-settings-page">
      <header className="activity-subpage-heading">
        <button type="button" className="activity-back-link" onClick={onBack}>
          <i className="fa-solid fa-arrow-left" aria-hidden="true"/> Voltar para Mais
        </button>
        <span className="section-heading__eyebrow">CONFIGURAÇÕES FINANCEIRAS</span>
        <PageTitle title="Dados para recebimento" />
        <p>Configure as informações que os alunos ativos verão na área Meu financeiro.</p>
      </header>

      {isLoading ? <ListSkeleton rows={3}/> : null}
      {error ? <p className="inline-error" role="alert">{describeSupabaseError("Dados para recebimento", error)}</p> : null}
      {!isLoading && !error ? (
        <section className="feature-panel finance-payment-settings">
          <div className="finance-section__heading">
            <div>
              <h2>Informações de recebimento</h2>
              <p className="form-hint">Esses dados ficam disponíveis aos alunos ativos para facilitar os pagamentos.</p>
            </div>
            {!data?.paymentSettingsUnavailable ? (
              <Button type="button" variant="secondary" className="finance-payment-settings__toggle" onClick={() => setEditing((open) => !open)}>
                <i className={"fa-solid " + (editing ? "fa-chevron-up" : "fa-pen")} aria-hidden="true"/>
                {editing ? "Fechar" : hasSettings ? "Editar" : "Configurar"}
              </Button>
            ) : null}
          </div>

          {data?.paymentSettingsUnavailable ? (
            <p className="inline-error" role="alert">A estrutura dos dados de recebimento ainda não foi criada no Supabase. Aplique a migration 202612130025_payment_settings.sql para habilitar esse cadastro.</p>
          ) : hasSettings ? (
            <div className="finance-payment-settings__summary">
              <i className="fa-solid fa-circle-check" aria-hidden="true"/>
              <span>
                {settings?.pix_key ? "Chave Pix cadastrada" : "Pix não informado"}
                {bankName ? " · " + bankName + (settings?.bank_code ? " · " + settings.bank_code : "") : ""}
                {settings?.recipient_name ? " · Titular: " + settings.recipient_name : ""}
              </span>
            </div>
          ) : (
            <p className="form-hint">Nenhum dado de recebimento cadastrado. Adicione uma chave Pix ou os dados bancários para que o aluno possa pagar sem depender de mensagens externas.</p>
          )}

          {editing && !data?.paymentSettingsUnavailable ? (
            <form className="finance-payment-form" onSubmit={handleSave}>
              <div className="finance-payment-form__grid">
                <FormField label="Nome do titular" htmlFor="payment-recipient-name" optional>
                  <input id="payment-recipient-name" value={draft.recipient_name} onChange={(event) => updateDraft("recipient_name", event.target.value)} maxLength={160} placeholder="Nome ou razão social"/>
                </FormField>
                <FormField label="CPF/CNPJ do titular" htmlFor="payment-recipient-document" optional>
                  <input id="payment-recipient-document" value={draft.recipient_document} onChange={(event) => updateDraft("recipient_document", event.target.value)} maxLength={30} placeholder="Documento do titular"/>
                </FormField>
                <FormField label="Chave Pix" htmlFor="payment-pix-key" optional>
                  <input id="payment-pix-key" value={draft.pix_key} onChange={(event) => updateDraft("pix_key", event.target.value)} maxLength={180} placeholder="Chave Pix para recebimento"/>
                </FormField>
                <FormField label="Tipo da chave Pix" htmlFor="payment-pix-type" optional>
                  <select id="payment-pix-type" value={draft.pix_key_type} onChange={(event) => updateDraft("pix_key_type", event.target.value)}>
                    <option value="">Selecione</option>
                    <option value="cpf">CPF</option>
                    <option value="cnpj">CNPJ</option>
                    <option value="email">E-mail</option>
                    <option value="phone">Telefone</option>
                    <option value="random">Aleatória</option>
                  </select>
                </FormField>
                <FormField label="Banco" htmlFor="payment-bank-name" optional>
                  <input id="payment-bank-name" value={draft.bank_name} onChange={(event) => updateDraft("bank_name", event.target.value)} maxLength={100} placeholder="Nome do banco"/>
                </FormField>
                <FormField label="Código do banco" htmlFor="payment-bank-code" optional>
                  <input id="payment-bank-code" value={draft.bank_code} onChange={(event) => updateDraft("bank_code", event.target.value)} maxLength={12} placeholder="Código bancário"/>
                </FormField>
                <FormField label="Agência" htmlFor="payment-bank-branch" optional>
                  <input id="payment-bank-branch" value={draft.bank_branch} onChange={(event) => updateDraft("bank_branch", event.target.value)} maxLength={30} placeholder="Número da agência"/>
                </FormField>
                <FormField label="Conta" htmlFor="payment-bank-account" optional>
                  <input id="payment-bank-account" value={draft.bank_account} onChange={(event) => updateDraft("bank_account", event.target.value)} maxLength={40} placeholder="Número da conta"/>
                </FormField>
                <FormField label="Dígito" htmlFor="payment-bank-account-digit" optional>
                  <input id="payment-bank-account-digit" value={draft.bank_account_digit} onChange={(event) => updateDraft("bank_account_digit", event.target.value)} maxLength={8} placeholder="Dígito"/>
                </FormField>
                <FormField label="Tipo de conta" htmlFor="payment-bank-account-type" optional>
                  <select id="payment-bank-account-type" value={draft.bank_account_type} onChange={(event) => updateDraft("bank_account_type", event.target.value)}>
                    <option value="">Selecione</option>
                    <option value="checking">Corrente</option>
                    <option value="savings">Poupança</option>
                    <option value="payment">Pagamento</option>
                  </select>
                </FormField>
              </div>
              <FormField label="Orientações para pagamento" htmlFor="payment-instructions" optional>
                <textarea id="payment-instructions" value={draft.payment_instructions} onChange={(event) => updateDraft("payment_instructions", event.target.value)} rows={3} maxLength={1200} placeholder="Informe detalhes como identificação do pagamento ou prazo para envio do comprovante."/>
              </FormField>
              <div className="finance-payment-form__actions">
                <Button type="button" variant="secondary" onClick={() => setEditing(false)} disabled={saving}>Cancelar</Button>
                <Button type="submit" isLoading={saving} loadingLabel="Salvando...">Salvar dados de recebimento</Button>
              </div>
            </form>
          ) : null}
        </section>
      ) : null}
    </section>
  );
}
