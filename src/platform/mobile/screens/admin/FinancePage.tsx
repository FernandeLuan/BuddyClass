import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { Modal } from "../../../../components/ui/Modal";
import { FilterModal } from "../../../../components/ui/FilterModal";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";

type ChargeStatus = "pending" | "paid" | "canceled";
type Charge = {
  id: string;
  student_id: string;
  amount: number;
  currency: string;
  due_date: string;
  status: ChargeStatus;
  created_at: string;
};
type FinanceStudent = {
  profile_id: string;
  account_status: "invited" | "active" | "inactive";
  profile: { full_name: string; role: string } | null;
};
type PaymentSettings = {
  id: number;
  recipient_name: string | null;
  recipient_document: string | null;
  pix_key: string | null;
  pix_key_type: string | null;
  bank_name: string | null;
  bank_code: string | null;
  bank_branch: string | null;
  bank_account: string | null;
  bank_account_digit: string | null;
  bank_account_type: string | null;
  payment_instructions: string | null;
};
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
type FinanceData = { charges: Charge[]; students: FinanceStudent[]; paymentSettings: PaymentSettings | null; paymentSettingsUnavailable: boolean };
const emptyPaymentDraft: PaymentSettingsDraft = {
  recipient_name: "", recipient_document: "", pix_key: "", pix_key_type: "",
  bank_name: "", bank_code: "", bank_branch: "", bank_account: "",
  bank_account_digit: "", bank_account_type: "", payment_instructions: "",
};
type ChargeFilter = "all" | "overdue" | "pending" | "paid" | "canceled";

function localDateValue() {
  const today = new Date();
  return [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
}

function formatMoney(amount: number, currency: string) {
  const code = currency.trim() || "BRL";
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: code }).format(amount);
  } catch {
    return amount.toFixed(2) + " " + code;
  }
}

function formatDate(value: string) {
  return new Date(value + "T12:00:00").toLocaleDateString("pt-BR");
}

export function FinancePage() {
  const { data, isLoading, error, refetch } = useCachedQuery<FinanceData>(
    "admin:finance",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const [chargesQuery, studentsQuery, paymentSettingsQuery] = await Promise.all([
        supabase.from("charges").select("id,student_id,amount,currency,due_date,status,created_at").order("due_date", { ascending: true }),
        supabase.from("student_profiles")
          .select("profile_id,account_status,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,role)")
          .eq("profile.role", "student")
          .order("entry_date", { ascending: false }),
        supabase.from("payment_settings")
          .select("id,recipient_name,recipient_document,pix_key,pix_key_type,bank_name,bank_code,bank_branch,bank_account,bank_account_digit,bank_account_type,payment_instructions")
          .eq("id", 1)
          .maybeSingle(),
      ]);
      if (chargesQuery.error) throw chargesQuery.error;
      if (studentsQuery.error) throw studentsQuery.error;
      const paymentSettingsCode = (paymentSettingsQuery.error as { code?: string } | null)?.code;
      const paymentSettingsUnavailable = Boolean(
        paymentSettingsQuery.error && paymentSettingsCode !== "PGRST205" && paymentSettingsCode !== "42P01"
      );
      if (paymentSettingsUnavailable) throw paymentSettingsQuery.error;
      return {
        charges: (chargesQuery.data ?? []) as Charge[],
        students: (studentsQuery.data ?? []) as unknown as FinanceStudent[],
        paymentSettings: (paymentSettingsQuery.data ?? null) as PaymentSettings | null,
        paymentSettingsUnavailable: Boolean(paymentSettingsQuery.error),
      };
    },
    30_000,
  );

  const charges = data?.charges ?? [];
  const students = data?.students ?? [];
  const activeStudents = students.filter((student) => student.account_status === "active" && student.profile);
  const [studentId, setStudentId] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(localDateValue);
  const [filter, setFilter] = useState<ChargeFilter>("all");
  const [draftFilter, setDraftFilter] = useState<ChargeFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyChargeId, setBusyChargeId] = useState<string | null>(null);
  const [expandedChargeId, setExpandedChargeId] = useState<string | null>(null);
  const [paymentSettingsOpen, setPaymentSettingsOpen] = useState(false);
  const [savingPaymentSettings, setSavingPaymentSettings] = useState(false);
  const [paymentDraft, setPaymentDraft] = useState<PaymentSettingsDraft>(emptyPaymentDraft);
  const { confirm, notify } = useFeedback();

  useEffect(() => {
    if (!studentId && activeStudents[0]) setStudentId(activeStudents[0].profile_id);
    if (studentId && !activeStudents.some((student) => student.profile_id === studentId)) {
      setStudentId(activeStudents[0]?.profile_id ?? "");
    }
  }, [activeStudents, studentId]);

  useEffect(() => {
    const settings = data?.paymentSettings;
    if (!settings) return;
    setPaymentDraft({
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

  const today = localDateValue();
  const paymentState = (charge: Charge): ChargeFilter => (
    charge.status === "pending" && charge.due_date < today ? "overdue" : charge.status
  );
  const totals = useMemo(() => charges.reduce(
    (result, charge) => {
      const value = Number(charge.amount) || 0;
      const state = paymentState(charge);
      result[state === "overdue" ? "overdue" : charge.status] += value;
      result.counts[state === "overdue" ? "overdue" : charge.status] += 1;
      return result;
    },
    { pending: 0, overdue: 0, paid: 0, canceled: 0, counts: { pending: 0, overdue: 0, paid: 0, canceled: 0 } },
  ), [charges, today]);

  const totalValue = totals.pending + totals.overdue + totals.paid + totals.canceled;
  const percent = (value: number) => totalValue > 0 ? (value / totalValue * 100) + "%" : "0%";
  const studentName = (id: string) => students.find((student) => student.profile_id === id)?.profile?.full_name ?? "Aluno não localizado";
  const overdueCount = totals.counts.overdue;
  const unpaidCount = totals.counts.pending;

  const visibleCharges = charges
    .filter((charge) => {
      const state = paymentState(charge);
      const matchesStatus = filter === "all" || state === filter;
      const term = search.trim().toLocaleLowerCase("pt-BR");
      const matchesSearch = !term || [
        studentName(charge.student_id),
        formatMoney(Number(charge.amount), charge.currency),
        formatDate(charge.due_date),
      ].some((value) => value.toLocaleLowerCase("pt-BR").includes(term));
      return matchesStatus && matchesSearch;
    })
    .sort((a, b) => {
      const rank: Record<ChargeFilter, number> = { overdue: 0, pending: 1, paid: 2, canceled: 3, all: 4 };
      const stateDifference = rank[paymentState(a)] - rank[paymentState(b)];
      if (stateDifference !== 0) return stateDifference;
      if (paymentState(a) === "overdue" || paymentState(a) === "pending") {
        return a.due_date.localeCompare(b.due_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });

  const filterOptions: { value: ChargeFilter; label: string; count: number }[] = [
    { value: "all", label: "Todas", count: charges.length },
    { value: "overdue", label: "Em atraso", count: overdueCount },
    { value: "pending", label: "Em aberto", count: unpaidCount },
    { value: "paid", label: "Já pagas", count: totals.counts.paid },
    { value: "canceled", label: "Canceladas", count: totals.counts.canceled },
  ];

  function openFilters() {
    setDraftFilter(filter);
    setFilterOpen(true);
  }

  function openCreateModal() {
    setStudentId(activeStudents[0]?.profile_id ?? "");
    setAmount("");
    setDueDate(localDateValue());
    setCreateOpen(true);
  }

  async function createCharge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || saving) return;
    const parsedAmount = Number(amount.replace(",", "."));
    if (!studentId || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || !dueDate) {
      notify("Selecione um aluno ativo, informe um valor válido e defina o vencimento.", "warning");
      return;
    }
    setSaving(true);
    try {
      const { error: insertError } = await supabase.from("charges").insert({
        student_id: studentId,
        amount: parsedAmount,
        currency: "BRL",
        due_date: dueDate,
      });
      if (insertError) throw insertError;
      setCreateOpen(false);
      setAmount("");
      setDueDate(localDateValue());
      invalidateCachedQueries("admin:finance");
      await refetch();
      notify("Cobrança registrada.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Registro da cobrança", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  function updatePaymentDraft(field: keyof PaymentSettingsDraft, value: string) {
    setPaymentDraft((current) => ({ ...current, [field]: value }));
  }

  async function savePaymentSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || savingPaymentSettings) return;
    if (!paymentDraft.pix_key.trim() && !paymentDraft.bank_account.trim()) {
      notify("Informe uma chave Pix ou uma conta bancária para disponibilizar os dados aos alunos.", "warning");
      return;
    }
    setSavingPaymentSettings(true);
    try {
      const { error: saveError } = await supabase.from("payment_settings").upsert({
        id: 1,
        recipient_name: paymentDraft.recipient_name.trim() || null,
        recipient_document: paymentDraft.recipient_document.trim() || null,
        pix_key: paymentDraft.pix_key.trim() || null,
        pix_key_type: paymentDraft.pix_key_type || null,
        bank_name: paymentDraft.bank_name.trim() || null,
        bank_code: paymentDraft.bank_code.trim() || null,
        bank_branch: paymentDraft.bank_branch.trim() || null,
        bank_account: paymentDraft.bank_account.trim() || null,
        bank_account_digit: paymentDraft.bank_account_digit.trim() || null,
        bank_account_type: paymentDraft.bank_account_type || null,
        payment_instructions: paymentDraft.payment_instructions.trim() || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
      if (saveError) throw saveError;
      invalidateCachedQueries("admin:finance");
      await refetch();
      setPaymentSettingsOpen(false);
      notify("Dados para recebimento atualizados. Os alunos ativos já podem consultá-los.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Dados para recebimento", cause), "error");
    } finally {
      setSavingPaymentSettings(false);
    }
  }

  async function confirmPayment(charge: Charge) {
    if (!supabase || busyChargeId) return;
    const confirmed = await confirm({
      title: "Confirmar pagamento?",
      description: "Registrar o recebimento de " + formatMoney(Number(charge.amount), charge.currency) + " de " + studentName(charge.student_id) + "?",
      confirmLabel: "Confirmar pagamento",
      tone: "primary",
      icon: "fa-circle-check",
    });
    if (!confirmed) return;
    setBusyChargeId(charge.id);
    try {
      const { error: paymentError } = await supabase.rpc("confirm_charge_payment", { p_charge_id: charge.id, p_note: null });
      if (paymentError) throw paymentError;
      invalidateCachedQueries("admin:finance");
      await refetch();
      setExpandedChargeId(null);
      notify("Pagamento confirmado e registrado no histórico.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Confirmação do pagamento", cause), "error");
    } finally {
      setBusyChargeId(null);
    }
  }

  async function cancelCharge(charge: Charge) {
    if (!supabase || busyChargeId) return;
    const confirmed = await confirm({
      title: "Cancelar cobrança?",
      description: "A cobrança de " + formatMoney(Number(charge.amount), charge.currency) + " para " + studentName(charge.student_id) + " será cancelada. O registro permanecerá no histórico financeiro.",
      confirmLabel: "Cancelar cobrança",
      tone: "danger",
      icon: "fa-file-circle-xmark",
    });
    if (!confirmed) return;
    setBusyChargeId(charge.id);
    try {
      const { error: cancelError } = await supabase.rpc("cancel_charge", { p_charge_id: charge.id });
      if (cancelError) throw cancelError;
      invalidateCachedQueries("admin:finance");
      await refetch();
      setExpandedChargeId(null);
      notify("Cobrança cancelada.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Cancelamento da cobrança", cause), "error");
    } finally {
      setBusyChargeId(null);
    }
  }

  const loadError = error ? describeSupabaseError("Financeiro", error) : "";

  return (
    <section className="feature-page finance-page directory-page">
      {isLoading ? <ListSkeleton rows={4} /> : null}
      {!isLoading && loadError ? <p className="inline-error" role="alert">{loadError}</p> : null}

      {!isLoading && !loadError ? (
        <>
          <div className="overview-stat-grid overview-stat-grid--3 finance-overview" aria-label="Resumo financeiro">
            <button type="button" className={"overview-stat overview-stat--amber overview-stat--interactive" + (filter==="pending" ? " is-selected" : "")} aria-pressed={filter==="pending"} onClick={()=>{setFilter(current=>current==="pending"?"all":"pending");setDraftFilter(current=>current==="pending"?"all":"pending");}}>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.pending, "BRL")}</strong>
                <small>Em aberto · {totals.counts.pending}</small>
              </span>
              <span className="overview-stat__track"><i style={{ width: percent(totals.pending) }} /></span>
            </button>
            <button type="button" className={"overview-stat overview-stat--violet overview-stat--interactive" + (filter==="overdue" ? " is-selected" : "")} aria-pressed={filter==="overdue"} onClick={()=>{setFilter(current=>current==="overdue"?"all":"overdue");setDraftFilter(current=>current==="overdue"?"all":"overdue");}}>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.overdue, "BRL")}</strong>
                <small>Em atraso · {totals.counts.overdue}</small>
              </span>
              <span className="overview-stat__track"><i style={{ width: percent(totals.overdue) }} /></span>
            </button>
            <button type="button" className={"overview-stat overview-stat--green overview-stat--interactive" + (filter==="paid" ? " is-selected" : "")} aria-pressed={filter==="paid"} onClick={()=>{setFilter(current=>current==="paid"?"all":"paid");setDraftFilter(current=>current==="paid"?"all":"paid");}}>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.paid, "BRL")}</strong>
                <small>Já pago · {totals.counts.paid}</small>
              </span>
              <span className="overview-stat__track"><i style={{ width: percent(totals.paid) }} /></span>
            </button>
          </div>

          <section className="feature-panel finance-payment-settings">
            <div className="finance-section__heading">
              <div>
                <h2>Dados para recebimento</h2>
                <p className="form-hint">As informações cadastradas aqui aparecem em Meu financeiro para os alunos ativos.</p>
              </div>
              <Button type="button" variant="secondary" className="finance-payment-settings__toggle" onClick={() => setPaymentSettingsOpen((open) => !open)}>
                <i className={"fa-solid " + (paymentSettingsOpen ? "fa-chevron-up" : "fa-pen")} aria-hidden="true"/>
                {paymentSettingsOpen ? "Fechar" : data?.paymentSettings ? "Editar" : "Configurar"}
              </Button>
            </div>
            {data?.paymentSettingsUnavailable ? (
              <p className="inline-error" role="alert">A estrutura dos dados de recebimento ainda não foi criada no Supabase. Aplique a migration 202612130025_payment_settings.sql para habilitar esse cadastro.</p>
            ) : data?.paymentSettings?.pix_key || data?.paymentSettings?.bank_name ? (
              <p className="finance-payment-settings__summary">
                <i className="fa-solid fa-circle-check" aria-hidden="true"/>
                {data.paymentSettings.pix_key ? "Chave Pix cadastrada" : "Pix não informado"}
                {data.paymentSettings.bank_name ? " · " + data.paymentSettings.bank_name.replace(/\\s*-\\s*Instituição de Pagamento\\s*$/i, "").trim() + (data.paymentSettings.bank_code ? " · " + data.paymentSettings.bank_code : "") : ""}
                {data.paymentSettings.recipient_name ? " · Titular: " + data.paymentSettings.recipient_name : ""}
              </p>
            ) : (
              <p className="form-hint">Nenhum dado de recebimento cadastrado. Adicione uma chave Pix ou os dados bancários para que o aluno possa pagar sem depender de mensagens externas.</p>
            )}
            {paymentSettingsOpen ? (
              <form className="finance-payment-form" onSubmit={savePaymentSettings}>
                <div className="finance-payment-form__grid">
                  <FormField label="Nome do titular" htmlFor="payment-recipient-name" optional>
                    <input id="payment-recipient-name" value={paymentDraft.recipient_name} onChange={(event) => updatePaymentDraft("recipient_name", event.target.value)} maxLength={160} placeholder="Nome ou razão social"/>
                  </FormField>
                  <FormField label="CPF/CNPJ do titular" htmlFor="payment-recipient-document" optional>
                    <input id="payment-recipient-document" value={paymentDraft.recipient_document} onChange={(event) => updatePaymentDraft("recipient_document", event.target.value)} maxLength={30} placeholder="Documento do titular"/>
                  </FormField>
                  <FormField label="Chave Pix" htmlFor="payment-pix-key" optional>
                    <input id="payment-pix-key" value={paymentDraft.pix_key} onChange={(event) => updatePaymentDraft("pix_key", event.target.value)} maxLength={180} placeholder="Chave Pix para recebimento"/>
                  </FormField>
                  <FormField label="Tipo da chave Pix" htmlFor="payment-pix-type" optional>
                    <select id="payment-pix-type" value={paymentDraft.pix_key_type} onChange={(event) => updatePaymentDraft("pix_key_type", event.target.value)}>
                      <option value="">Selecione</option>
                      <option value="cpf">CPF</option>
                      <option value="cnpj">CNPJ</option>
                      <option value="email">E-mail</option>
                      <option value="phone">Telefone</option>
                      <option value="random">Aleatória</option>
                    </select>
                  </FormField>
                  <FormField label="Banco" htmlFor="payment-bank-name" optional>
                    <input id="payment-bank-name" value={paymentDraft.bank_name} onChange={(event) => updatePaymentDraft("bank_name", event.target.value)} maxLength={100} placeholder="Nome do banco"/>
                  </FormField>
                  <FormField label="Código do banco" htmlFor="payment-bank-code" optional>
                    <input id="payment-bank-code" value={paymentDraft.bank_code} onChange={(event) => updatePaymentDraft("bank_code", event.target.value)} maxLength={12} placeholder="Código bancário"/>
                  </FormField>
                  <FormField label="Agência" htmlFor="payment-bank-branch" optional>
                    <input id="payment-bank-branch" value={paymentDraft.bank_branch} onChange={(event) => updatePaymentDraft("bank_branch", event.target.value)} maxLength={30} placeholder="Número da agência"/>
                  </FormField>
                  <FormField label="Conta" htmlFor="payment-bank-account" optional>
                    <input id="payment-bank-account" value={paymentDraft.bank_account} onChange={(event) => updatePaymentDraft("bank_account", event.target.value)} maxLength={40} placeholder="Número da conta"/>
                  </FormField>
                  <FormField label="Dígito" htmlFor="payment-bank-account-digit" optional>
                    <input id="payment-bank-account-digit" value={paymentDraft.bank_account_digit} onChange={(event) => updatePaymentDraft("bank_account_digit", event.target.value)} maxLength={8} placeholder="Dígito"/>
                  </FormField>
                  <FormField label="Tipo de conta" htmlFor="payment-bank-account-type" optional>
                    <select id="payment-bank-account-type" value={paymentDraft.bank_account_type} onChange={(event) => updatePaymentDraft("bank_account_type", event.target.value)}>
                      <option value="">Selecione</option>
                      <option value="checking">Corrente</option>
                      <option value="savings">Poupança</option>
                      <option value="payment">Pagamento</option>
                    </select>
                  </FormField>
                </div>
                <FormField label="Orientações para pagamento" htmlFor="payment-instructions" optional>
                  <textarea id="payment-instructions" value={paymentDraft.payment_instructions} onChange={(event) => updatePaymentDraft("payment_instructions", event.target.value)} rows={3} maxLength={1200} placeholder="Informe detalhes como identificação do pagamento ou prazo para envio do comprovante."/>
                </FormField>
                <div className="finance-payment-form__actions">
                  <Button type="button" variant="secondary" onClick={() => setPaymentSettingsOpen(false)} disabled={savingPaymentSettings}>Cancelar</Button>
                  <Button type="submit" isLoading={savingPaymentSettings} loadingLabel="Salvando...">Salvar dados de recebimento</Button>
                </div>
              </form>
            ) : null}
          </section>

          <div className="finance-toolbar student-toolbar">
            <label className="directory-search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar cobrança"
                aria-label="Buscar por nome do aluno, valor ou vencimento"
              />
            </label>
            <button
              type="button"
              className={filterOpen || filter !== "all" ? "student-toolbar__icon-button is-active" : "student-toolbar__icon-button"}
              aria-label="Filtrar cobranças"
              aria-expanded={filterOpen}
              onClick={openFilters}
            >
              <i className="fa-solid fa-sliders" aria-hidden="true" />
              {filter !== "all" ? <span className="student-toolbar__filter-indicator" /> : null}
            </button>
            <button
              type="button"
              className="student-toolbar__add"
              onClick={openCreateModal}
              aria-label="Registrar cobrança"
              title="Registrar cobrança"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" />
            </button>
          </div>

          {filterOpen ? (
            <FilterModal
              description="Escolha quais cobranças deseja visualizar."
              onClose={() => setFilterOpen(false)}
              onClear={() => setDraftFilter("all")}
              onApply={() => { setFilter(draftFilter); setFilterOpen(false); }}
            >
              <FormField label="Situação" htmlFor="finance-status-filter">
                <select id="finance-status-filter" value={draftFilter} onChange={(event) => setDraftFilter(event.target.value as ChargeFilter)}>
                  {filterOptions.map((option) => <option key={option.value} value={option.value}>{option.label} ({option.count})</option>)}
                </select>
              </FormField>
            </FilterModal>
          ) : null}

          <section className="feature-panel finance-charges" aria-labelledby="finance-charges-title">
            <div className="finance-section__heading">
              <div>
                <h2 id="finance-charges-title">Cobranças registradas</h2>
                <p className="form-hint">{visibleCharges.length} de {charges.length} lançamento(s)</p>
              </div>
              <span className="page-count">{charges.length}</span>
            </div>

            {visibleCharges.length === 0 ? (
              <div className="finance-empty">
                <EmptyState
                  icon={search || filter !== "all" ? "fa-filter-circle-xmark" : "fa-receipt"}
                  title={search || filter !== "all" ? "Nenhuma cobrança encontrada" : "Nenhuma cobrança registrada"}
                  description={search || filter !== "all" ? "Ajuste a busca ou selecione outra situação no filtro." : "Use o botão + para registrar a primeira cobrança individual."}
                />
              </div>
            ) : (
              <div className="charge-list">
                {visibleCharges.map((charge) => (
                  <article className="charge-row" key={charge.id}>
                    <div className="charge-row__top">
                      <div className="charge-row__identity">
                        <strong>{studentName(charge.student_id)}</strong>
                              </div>
                      <strong className="charge-row__amount">{formatMoney(Number(charge.amount), charge.currency)}</strong>
                    </div>
                    <div className="charge-row__meta">
                      <span>Vencimento: {formatDate(charge.due_date)}</span>
                      <span className={"status-pill status-pill--" + (paymentState(charge) === "overdue" ? "pending" : charge.status)}>
                        {paymentState(charge) === "overdue" ? "Em atraso" : paymentState(charge) === "pending" ? "Em aberto" : charge.status === "paid" ? "Já pago" : "Cancelado"}
                      </span>
                      {charge.status === "pending" ? (
                        <button
                          className="compact-row__edit"
                          type="button"
                          onClick={() => setExpandedChargeId(current => current === charge.id ? null : charge.id)}
                          disabled={busyChargeId !== null}
                          aria-expanded={expandedChargeId === charge.id}
                          aria-controls={"charge-actions-" + charge.id}
                          aria-label={(expandedChargeId === charge.id ? "Ocultar ações da cobrança de " : "Mostrar ações da cobrança de ") + studentName(charge.student_id)}
                        >
                          <i className="fa-solid fa-pen" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    {charge.status === "pending" && expandedChargeId === charge.id ? (
                      <div className="charge-row__actions" id={"charge-actions-" + charge.id}>
                        <button className="text-button" type="button" onClick={() => void confirmPayment(charge)} disabled={busyChargeId !== null}>
                          <i className="fa-solid fa-check" aria-hidden="true" />
                          {busyChargeId === charge.id ? "Processando..." : "Confirmar pagamento"}
                        </button>
                        <button className="text-button text-button--danger" type="button" onClick={() => void cancelCharge(charge)} disabled={busyChargeId !== null}>
                          Cancelar cobrança
                        </button>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}

      {createOpen ? (
        <Modal
          title="Registrar cobrança"
          description="Lançamento individual para um aluno ativo."
          eyebrow="FINANCEIRO"
          icon="fa-file-invoice-dollar"
          className="directory-create-modal"
          onClose={() => { if (!saving) setCreateOpen(false); }}
          closeOnBackdrop={!saving}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancelar</Button>
              <Button type="submit" form="create-charge-form" isLoading={saving} loadingLabel="Registrando..." disabled={activeStudents.length === 0 || !studentId || !amount || Number(amount.replace(",", ".")) <= 0 || !dueDate}>
                Registrar cobrança
              </Button>
            </>
          }
        >
          <form id="create-charge-form" className="modal-form" onSubmit={createCharge}>
            <FormField label="Aluno" htmlFor="charge-student">
              <select id="charge-student" value={studentId} onChange={(event) => setStudentId(event.target.value)} required disabled={activeStudents.length === 0}>
                <option value="">Selecione um aluno</option>
                {activeStudents.map((student) => <option key={student.profile_id} value={student.profile_id}>{student.profile?.full_name ?? "Aluno"}</option>)}
              </select>
            </FormField>
            <FormField label="Valor da cobrança" htmlFor="charge-amount">
              <div className="finance-amount-field">
                <span>R$</span>
                <input id="charge-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} required />
              </div>
            </FormField>
            <FormField label="Data de vencimento" htmlFor="charge-due-date">
              <div className="finance-date-field">
                <input id="charge-due-date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required />
              </div>
            </FormField>
            {activeStudents.length === 0 ? <p className="form-hint">Não há alunos ativos para receber uma cobrança. Cadastre ou reative um aluno na área Alunos.</p> : null}
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
