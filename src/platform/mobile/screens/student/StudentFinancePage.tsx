import { useMemo, useState } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useCachedQuery } from "../../../../lib/queryCache";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";

type ChargeStatus = "pending" | "paid" | "canceled";
type StudentChargeFilter = "all" | "pending" | "overdue" | "paid";
type StudentCharge = {
  id: string;
  amount: number;
  currency: string;
  due_date: string;
  status: ChargeStatus;
  created_at: string;
};
type PaymentRecord = {
  id: string;
  charge_id: string;
  amount: number;
  paid_at: string;
  note: string | null;
};
type BillingProfile = {
  amount: number;
  currency: string;
  due_day: number | null;
  payment_instructions: string | null;
  active: boolean;
};
type BillingSchedule = {
  id: string;
  amount: number;
  currency: string;
  frequency: "weekly" | "biweekly" | "monthly" | "custom";
  custom_interval_days: number | null;
  next_due_date: string;
};
type StudentPaymentSettings = {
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
type StudentFinanceData = {
  profile: BillingProfile | null;
  schedules: BillingSchedule[];
  charges: StudentCharge[];
  payments: PaymentRecord[];
  paymentSettings: StudentPaymentSettings | null;
};

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currency.trim() || "BRL",
    }).format(Number(value) || 0);
  } catch {
    return (Number(value) || 0).toFixed(2) + " " + currency;
  }
}

function formatDate(value: string) {
  return new Date(value + "T12:00:00").toLocaleDateString("pt-BR");
}

function localToday() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function frequencyLabel(schedule: BillingSchedule) {
  switch (schedule.frequency) {
    case "weekly": return "Semanal";
    case "biweekly": return "A cada 15 dias";
    case "monthly": return "Mensal";
    case "custom": return schedule.custom_interval_days
      ? "A cada " + schedule.custom_interval_days + " dias"
      : "Personalizada";
  }
}

function chargeState(charge: StudentCharge, today: string) {
  if (charge.status === "pending" && charge.due_date < today) return "overdue";
  return charge.status;
}

function statusLabel(status: string) {
  if (status === "overdue") return "Em atraso";
  if (status === "pending") return "Em aberto";
  if (status === "paid") return "Já pago";
  return "Cancelado";
}

export function StudentFinancePage({ userId }: { userId: string }) {
  const { data, isLoading, error } = useCachedQuery<StudentFinanceData>(
    "student:finance:" + userId,
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");

      const [profileQuery, schedulesQuery, chargesQuery, paymentSettingsQuery] = await Promise.all([
        supabase.from("billing_profiles")
          .select("amount,currency,due_day,payment_instructions,active")
          .eq("student_id", userId)
          .maybeSingle(),
        supabase.from("billing_schedules")
          .select("id,amount,currency,frequency,custom_interval_days,next_due_date")
          .eq("student_id", userId)
          .eq("active", true)
          .order("next_due_date", { ascending: true }),
        supabase.from("charges")
          .select("id,amount,currency,due_date,status,created_at")
          .eq("student_id", userId)
          .order("due_date", { ascending: false }),
        supabase.from("payment_settings")
          .select("recipient_name,recipient_document,pix_key,pix_key_type,bank_name,bank_code,bank_branch,bank_account,bank_account_digit,bank_account_type,payment_instructions")
          .eq("id", 1)
          .maybeSingle(),
      ]);

      if (profileQuery.error) throw profileQuery.error;
      if (schedulesQuery.error) throw schedulesQuery.error;
      if (chargesQuery.error) throw chargesQuery.error;
      const paymentSettingsCode = (paymentSettingsQuery.error as { code?: string } | null)?.code;
      if (paymentSettingsQuery.error && paymentSettingsCode !== "PGRST205" && paymentSettingsCode !== "42P01") {
        throw paymentSettingsQuery.error;
      }

      const charges = (chargesQuery.data ?? []) as StudentCharge[];
      const chargeIds = charges.map(charge => charge.id);
      const paymentsQuery = chargeIds.length
        ? await supabase.from("payment_records")
            .select("id,charge_id,amount,paid_at,note")
            .in("charge_id", chargeIds)
            .order("paid_at", { ascending: false })
        : { data: [], error: null };

      if (paymentsQuery.error) throw paymentsQuery.error;

      return {
        profile: (profileQuery.data ?? null) as BillingProfile | null,
        schedules: (schedulesQuery.data ?? []) as BillingSchedule[],
        charges,
        payments: (paymentsQuery.data ?? []) as PaymentRecord[],
        paymentSettings: (paymentSettingsQuery.data ?? null) as StudentPaymentSettings | null,
      };
    },
    30_000,
  );

  const today = localToday();
  const charges = data?.charges ?? [];
  const [chargeFilter,setChargeFilter] = useState<StudentChargeFilter>("all");
  const [pixCopied,setPixCopied] = useState(false);
  const { notify } = useFeedback();
  const paymentsByCharge = useMemo(() => {
    const map = new Map<string, PaymentRecord>();
    for (const payment of data?.payments ?? []) map.set(payment.charge_id, payment);
    return map;
  }, [data?.payments]);

  const totals = useMemo(() => charges.reduce(
    (result, charge) => {
      const amount = Number(charge.amount) || 0;
      if (charge.status === "pending" && charge.due_date < today) result.overdue += amount;
      else if (charge.status === "pending") result.open += amount;
      if (charge.status === "paid") result.paid += amount;
      return result;
    },
    { open: 0, paid: 0, overdue: 0 },
  ), [charges, today]);

  const paymentSettings = data?.paymentSettings;
  const visibleCharges = useMemo(
    () => charges.filter((charge) => {
      if (chargeFilter === "all") return true;
      return chargeState(charge, today) === chargeFilter;
    }),
    [charges, chargeFilter, today],
  );
  const toggleChargeFilter = (nextFilter: Exclude<StudentChargeFilter,"all">) => {
    setChargeFilter((current) => current === nextFilter ? "all" : nextFilter);
  };
  const bankName = paymentSettings?.bank_name
    ?.replace(/\s*-\s*Instituição de Pagamento\s*$/i, "")
    .trim();
  async function copyPixKey() {
    const key = paymentSettings?.pix_key;
    if (!key) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Cópia não disponível neste navegador.");
      await navigator.clipboard.writeText(key);
      setPixCopied(true);
      notify("Chave Pix copiada.", "success");
    } catch {
      notify("Não foi possível copiar automaticamente. Selecione a chave Pix para copiá-la.", "warning");
    }
  }

  const hasPaymentSettings = Boolean(paymentSettings && (
    paymentSettings.pix_key || paymentSettings.bank_name || paymentSettings.payment_instructions
  ));
  const hasFinanceData = Boolean(
    data && (data.profile?.active || data.schedules.length || data.charges.length || hasPaymentSettings),
  );
  const loadError = error ? describeSupabaseError("Meu financeiro", error) : "";

  return (
    <section className="feature-page directory-page student-finance-page">
      {isLoading ? <ListSkeleton rows={4}/> : null}
      {!isLoading && loadError ? (
        <div className="feature-panel">
          <p className="inline-error" role="alert">{loadError}</p>
        </div>
      ) : null}

      {!isLoading && !loadError && data && !hasFinanceData ? (
        <div className="feature-panel finance-empty">
          <EmptyState
            icon="fa-wallet"
            title="Nenhuma informação financeira"
            description="Ainda não há plano, cobrança ou dados para pagamento disponíveis. O professor poderá cadastrar essas informações para consulta nesta área."
          />
        </div>
      ) : null}

      {!isLoading && !loadError && data && hasFinanceData ? (
        <>
          <details className="feature-panel student-payment-details">
            <summary className="student-payment-details__summary">
              <span className="student-payment-details__summary-copy">
                <strong>Dados para pagamento</strong>
                <small>Informações disponibilizadas pelo professor.</small>
              </span>
              <span className="student-payment-details__summary-actions">
                <span className="student-payment-details__icon"><i className="fa-solid fa-building-columns" aria-hidden="true"/></span>
                <i className="fa-solid fa-chevron-down student-payment-details__chevron" aria-hidden="true"/>
              </span>
            </summary>
            <div className="student-payment-details__body">
            {hasPaymentSettings ? (
              <div className="student-payment-details__content">
                {paymentSettings?.pix_key ? (
                  <div className="student-payment-method">
                    <div className="student-payment-method__heading">
                      <strong><i className="fa-brands fa-pix" aria-hidden="true"/> Pix</strong>
                      {paymentSettings.pix_key_type ? <span>{({cpf:"CPF",cnpj:"CNPJ",email:"E-mail",phone:"Telefone",random:"Aleatória"} as Record<string,string>)[paymentSettings.pix_key_type] ?? "Chave Pix"}</span> : null}
                    </div>
                    <div className="student-payment-key-row">
                      <div className="student-payment-method__value">{paymentSettings.pix_key}</div>
                      <button
                        type="button"
                        className="student-payment-copy-icon"
                        onClick={() => void copyPixKey()}
                        aria-label={pixCopied ? "Chave Pix copiada" : "Copiar chave Pix"}
                        title={pixCopied ? "Chave Pix copiada" : "Copiar chave Pix"}
                      >
                        <i className={"fa-solid " + (pixCopied ? "fa-check" : "fa-copy")} aria-hidden="true"/>
                      </button>
                    </div>
                  </div>
                ) : null}
                {paymentSettings?.bank_name || paymentSettings?.bank_branch || paymentSettings?.bank_account ? (
                  <div className="student-payment-method">
                    <strong><i className="fa-solid fa-building-columns" aria-hidden="true"/> Transferência bancária</strong>
                    {paymentSettings.bank_name ? <div className="student-payment-details__line"><span>Banco</span><strong>{bankName}{paymentSettings.bank_code ? " · " + paymentSettings.bank_code : ""}</strong></div> : null}
                    {paymentSettings.bank_branch ? <div className="student-payment-details__line"><span>Agência</span><strong>{paymentSettings.bank_branch}</strong></div> : null}
                    {paymentSettings.bank_account ? <div className="student-payment-details__line"><span>Conta</span><strong>{paymentSettings.bank_account}{paymentSettings.bank_account_digit ? "-" + paymentSettings.bank_account_digit : ""}{paymentSettings.bank_account_type ? " · " + ({checking:"Corrente",savings:"Poupança",payment:"Pagamento"} as Record<string,string>)[paymentSettings.bank_account_type] : ""}</strong></div> : null}
                  </div>
                ) : null}
                {paymentSettings?.recipient_name ? (
                  <div className="student-payment-details__line"><span>Titular</span><strong>{paymentSettings.recipient_name}</strong></div>
                ) : null}
                {paymentSettings?.recipient_document ? (
                  <div className="student-payment-details__line"><span>CPF/CNPJ</span><strong>{paymentSettings.recipient_document}</strong></div>
                ) : null}
                {paymentSettings?.payment_instructions ? (
                  <div className="student-finance-instructions">
                    <strong>Orientações</strong>
                    <p>{paymentSettings.payment_instructions}</p>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="form-hint">O professor ainda não cadastrou os dados para pagamento. Quando disponibilizar, eles aparecerão automaticamente aqui.</p>
            )}
            </div>
          </details>

          <div className="overview-stat-grid overview-stat-grid--3 finance-overview" aria-label="Resumo financeiro">
            <button type="button" className={"overview-stat overview-stat--amber overview-stat--interactive" + (chargeFilter==="pending" ? " is-selected" : "")} aria-pressed={chargeFilter==="pending"} onClick={()=>toggleChargeFilter("pending")}>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.open, "BRL")}</strong>
                <small>Em aberto</small>
              </span>
              <span className="overview-stat__track"><i style={{ width: (totals.open > 0 ? "100" : "0") + "%" }}/></span>
            </button>
            <button type="button" className={"overview-stat overview-stat--violet overview-stat--interactive" + (chargeFilter==="overdue" ? " is-selected" : "")} aria-pressed={chargeFilter==="overdue"} onClick={()=>toggleChargeFilter("overdue")}>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.overdue, "BRL")}</strong>
                <small>Em atraso</small>
              </span>
              <span className="overview-stat__track"><i style={{ width: (totals.overdue > 0 ? "100" : "0") + "%" }}/></span>
            </button>
            <button type="button" className={"overview-stat overview-stat--green overview-stat--interactive" + (chargeFilter==="paid" ? " is-selected" : "")} aria-pressed={chargeFilter==="paid"} onClick={()=>toggleChargeFilter("paid")}>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.paid, "BRL")}</strong>
                <small>Já pago</small>
              </span>
              <span className="overview-stat__track"><i style={{ width: (totals.paid > 0 ? "100" : "0") + "%" }}/></span>
            </button>
          </div>

          {data.profile?.active ? (
            <section className="feature-panel student-finance-plan">
              <div className="finance-section__heading">
                <div>
                  <h2>Plano atual</h2>
                  <p className="form-hint">Valor e vencimento cadastrados pelo professor.</p>
                </div>
                <span className="status-pill status-pill--active">Ativo</span>
              </div>
              <div className="student-finance-plan__detail">
                <strong>{formatMoney(Number(data.profile.amount), data.profile.currency)}</strong>
                {data.profile.due_day ? <span>Vencimento todo dia {data.profile.due_day}</span> : null}
              </div>
              {data.profile.payment_instructions ? (
                <div className="student-finance-instructions">
                  <strong>Orientações de pagamento</strong>
                  <p>{data.profile.payment_instructions}</p>
                </div>
              ) : null}
            </section>
          ) : null}

          {data.schedules.length ? (
            <section className="feature-panel student-finance-schedules">
              <div className="finance-section__heading">
                <div>
                  <h2>Próximos vencimentos</h2>
                  <p className="form-hint">Previsão do plano cadastrado.</p>
                </div>
              </div>
              {data.schedules.map(schedule => (
                <article className="student-finance-schedule" key={schedule.id}>
                  <div>
                    <strong>{formatMoney(Number(schedule.amount), schedule.currency)}</strong>
                    <small>{frequencyLabel(schedule)}</small>
                  </div>
                  <span>Próximo: {formatDate(schedule.next_due_date)}</span>
                </article>
              ))}
            </section>
          ) : null}

          <section className="feature-panel student-finance-charges">
            <div className="finance-section__heading">
              <div>
                <h2>Minhas cobranças</h2>
                <p className="form-hint">{visibleCharges.length} de {charges.length} lançamento(s)</p>
              </div>
              <span className="page-count">{charges.length}</span>
            </div>
            {visibleCharges.length ? (
              <div className="charge-list">
                {visibleCharges.map(charge => {
                  const state = chargeState(charge, today);
                  const payment = paymentsByCharge.get(charge.id);
                  return (
                    <article className="charge-row" key={charge.id}>
                      <div className="charge-row__top">
                        <div className="charge-row__identity">
                          <strong>Cobrança</strong>
                          <small>Registrada em {formatDate(charge.created_at.slice(0, 10))}</small>
                        </div>
                        <strong className="charge-row__amount">{formatMoney(Number(charge.amount), charge.currency)}</strong>
                      </div>
                      <div className="charge-row__meta">
                        <span>Vencimento: {formatDate(charge.due_date)}</span>
                        <span className={"status-pill status-pill--" + (state === "overdue" ? "pending" : state)}>
                          {statusLabel(state)}
                        </span>
                      </div>
                      {payment ? (
                        <div className="student-finance-payment">
                          <strong>Pagamento registrado</strong>
                          <span>{formatDate(payment.paid_at.slice(0, 10))} · {formatMoney(Number(payment.amount), charge.currency)}</span>
                          {payment.note ? <small>{payment.note}</small> : null}
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="finance-empty">
                <EmptyState
                  icon="fa-receipt"
                  title={chargeFilter==="all" ? "Nenhuma cobrança registrada" : "Nenhuma cobrança nesta situação"}
                  description={chargeFilter==="all" ? "Quando houver um lançamento financeiro para sua conta, ele aparecerá aqui." : "Selecione outro indicador para consultar as demais cobranças."}
                />
              </div>
            )}
          </section>
        </>
      ) : null}
    </section>
  );
}
