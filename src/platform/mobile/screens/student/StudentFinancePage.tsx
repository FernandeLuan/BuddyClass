import { useEffect, useMemo, useState } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { useCachedQuery } from "../../../../lib/queryCache";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { getStudentFinanceData, getUnmaterializedBillingForecasts, type StudentCharge, type PaymentRecord, type StudentFinanceData } from "../../../../features/finance/data";
import { useLanguage } from "../../../../i18n/LanguageProvider";

type StudentChargeFilter = "all" | "pending" | "future" | "paid";
type StudentFinanceListRow =
  | { kind: "charge"; key: string; charge: StudentCharge }
  | { kind: "forecast"; key: string; scheduleId: string; dueDate: string; amount: number; currency: string };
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

function chargeState(charge: StudentCharge, today: string) {
  if (charge.status !== "pending") return charge.status;
  if (charge.due_date.slice(0, 7) > today.slice(0, 7)) return "future";
  return "pending";
}

function statusLabel(status: string) {
  if (status === "overdue") return "Vencida";
  if (status === "pending") return "Em aberto";
  if (status === "future") return "Futuro";
  if (status === "paid") return "Já pago";
  return "Cancelado";
}

export function StudentFinancePage({ userId }: { userId: string }) {
  const { t } = useLanguage();
  const { data, isLoading, error } = useCachedQuery<StudentFinanceData>(
    "student:finance:" + userId,
    () => getStudentFinanceData(userId),
    30_000,
  );

  const today = localToday();
  const charges = data?.charges ?? [];
  const [chargeFilter,setChargeFilter] = useState<StudentChargeFilter>("pending");
  const [futureRowsLimit, setFutureRowsLimit] = useState(6);

  useEffect(() => {
    setFutureRowsLimit(6);
  }, [chargeFilter]);
  const [pixCopied,setPixCopied] = useState(false);
  const { notify } = useFeedback();
  const paymentsByCharge = useMemo(() => {
    const map = new Map<string, PaymentRecord>();
    for (const payment of data?.payments ?? []) map.set(payment.charge_id, payment);
    return map;
  }, [data?.payments]);

  const futureForecasts = useMemo(
    () => getUnmaterializedBillingForecasts(data?.schedules ?? [], charges, 12),
    [data?.schedules, charges],
  );
  const totals = useMemo(() => {
    const result = charges.reduce(
      (totalsByState, charge) => {
        const amount = Number(charge.amount) || 0;
        const state = chargeState(charge, today);
        if (state === "future") totalsByState.future += amount;
        else if (state === "pending") totalsByState.open += amount;
        else if (state === "paid") totalsByState.paid += amount;
        return totalsByState;
      },
      { open: 0, future: 0, paid: 0 },
    );
    for (const forecast of futureForecasts) result.future += forecast.amount;
    return result;
  }, [charges, today, futureForecasts]);

  const futureRows: StudentFinanceListRow[] = [
    ...charges
      .filter((charge) => chargeState(charge, today) === "future")
      .map((charge) => ({ kind: "charge" as const, key: charge.id, charge })),
    ...futureForecasts.map((forecast) => ({
      kind: "forecast" as const,
      key: forecast.id,
      scheduleId: forecast.schedule_id,
      dueDate: forecast.due_date,
      amount: forecast.amount,
      currency: forecast.currency,
    })),
  ].sort((a, b) => {
    const dateA = a.kind === "charge" ? a.charge.due_date : a.dueDate;
    const dateB = b.kind === "charge" ? b.charge.due_date : b.dueDate;
    return dateA.localeCompare(dateB);
  });

  const paymentSettings = data?.paymentSettings;
  const visibleCharges = useMemo(
    () => charges.filter((charge) => {
      if (chargeFilter === "all") return true;
      const state = chargeState(charge, today);
      return chargeFilter === "pending" ? state === "pending" : state === chargeFilter;
    }),
    [charges, chargeFilter, today],
  );
  const visibleFinanceRows: StudentFinanceListRow[] = chargeFilter === "future"
    ? futureRows
    : visibleCharges.map((charge) => ({ kind: "charge" as const, key: charge.id, charge }));
  const displayedFinanceRows = chargeFilter === "future"
    ? visibleFinanceRows.slice(0, futureRowsLimit)
    : visibleFinanceRows;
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
            title={t("Nenhuma informação financeira")}
            description={t("Ainda não há plano, cobrança ou dados para pagamento disponíveis. O professor poderá cadastrar essas informações para consulta nesta área.")}
          />
        </div>
      ) : null}

      {!isLoading && !loadError && data && hasFinanceData ? (
        <>


          <div className="overview-stat-grid overview-stat-grid--3 finance-overview finance-overview--three student-finance-summary" aria-label={t("Resumo financeiro")}>
            <button type="button" className={"overview-stat overview-stat--blue overview-stat--interactive student-finance-summary-card" + (chargeFilter==="pending" ? " is-selected" : "")} aria-pressed={chargeFilter==="pending"} onClick={()=>toggleChargeFilter("pending")}>
              <span className="student-finance-summary-card__icon" aria-hidden="true"><i className="fa-solid fa-wallet"/></span>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.open, "BRL")}</strong>
                <span className="student-finance-summary-card__label">
                  <small>{t("Em aberto")}</small>
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"/>
                </span>
              </span>
            </button>
            <button type="button" className={"overview-stat overview-stat--blue overview-stat--interactive student-finance-summary-card" + (chargeFilter==="future" ? " is-selected" : "")} aria-pressed={chargeFilter==="future"} onClick={()=>toggleChargeFilter("future")}>
              <span className="student-finance-summary-card__icon" aria-hidden="true"><i className="fa-solid fa-calendar-days"/></span>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.future, "BRL")}</strong>
                <span className="student-finance-summary-card__label">
                  <small>{t("A vencer")}</small>
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"/>
                </span>
              </span>
            </button>
            <button type="button" className={"overview-stat overview-stat--green overview-stat--interactive student-finance-summary-card student-finance-summary-card--paid" + (chargeFilter==="paid" ? " is-selected" : "")} aria-pressed={chargeFilter==="paid"} onClick={()=>toggleChargeFilter("paid")}>
              <span className="student-finance-summary-card__icon" aria-hidden="true"><i className="fa-solid fa-circle-check"/></span>
              <span className="overview-stat__copy">
                <strong>{formatMoney(totals.paid, "BRL")}</strong>
                <span className="student-finance-summary-card__label">
                  <small>{t("Pagos")}</small>
                  <i className="fa-solid fa-chevron-right" aria-hidden="true"/>
                </span>
              </span>
            </button>
          </div>
          <details className="feature-panel student-payment-details student-payment-details--compact">
            <summary className="student-payment-details__summary">
              <span className="student-payment-details__summary-copy">
                <strong>{t("Dados para pagamento")}</strong>
                <small>{t("Informações disponibilizadas pelo professor.")}</small>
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
                  <div className="student-payment-method student-payment-method--pix">
                    <div className="student-payment-method__heading">
                      <strong><i className="fa-brands fa-pix" aria-hidden="true"/> {t("Pix")}</strong>
                      {paymentSettings.pix_key_type ? <span>{({cpf:"CPF",cnpj:"CNPJ",email:"E-mail",phone:"Telefone",random:"Aleatória"} as Record<string,string>)[paymentSettings.pix_key_type] ?? "Chave Pix"}</span> : null}
                    </div>
                    <div className="student-payment-key-row">
                      <div className="student-payment-method__value">{paymentSettings.pix_key}</div>
                      <button
                        type="button"
                        className="student-payment-copy-icon"
                        onClick={() => void copyPixKey()}
                        aria-label={t(pixCopied ? "Chave Pix copiada" : "Copiar chave Pix")}
                        title={t(pixCopied ? "Chave Pix copiada" : "Copiar chave Pix")}
                      >
                        <i className={"fa-solid " + (pixCopied ? "fa-check" : "fa-copy")} aria-hidden="true"/>
                      </button>
                    </div>
                  </div>
                ) : null}
                {paymentSettings?.bank_name || paymentSettings?.bank_branch || paymentSettings?.bank_account ? (
                  <div className="student-payment-method">
                    <strong><i className="fa-solid fa-building-columns" aria-hidden="true"/> {t("Transferência bancária")}</strong>
                    {paymentSettings.bank_name ? <div className="student-payment-details__line"><span>{t("Banco")}</span><strong>{bankName}{paymentSettings.bank_code ? " · " + paymentSettings.bank_code : ""}</strong></div> : null}
                    {paymentSettings.bank_branch ? <div className="student-payment-details__line"><span>{t("Agência")}</span><strong>{paymentSettings.bank_branch}</strong></div> : null}
                    {paymentSettings.bank_account ? <div className="student-payment-details__line"><span>{t("Conta")}</span><strong>{paymentSettings.bank_account}{paymentSettings.bank_account_digit ? "-" + paymentSettings.bank_account_digit : ""}{paymentSettings.bank_account_type ? " · " + t(({checking:"Corrente",savings:"Poupança",payment:"Pagamento"} as Record<string,string>)[paymentSettings.bank_account_type]) : ""}</strong></div> : null}
                  </div>
                ) : null}
                {paymentSettings?.recipient_name ? (
                  <div className="student-payment-details__line"><span>{t("Titular")}</span><strong>{paymentSettings.recipient_name}</strong></div>
                ) : null}
                {paymentSettings?.recipient_document ? (
                  <div className="student-payment-details__line"><span>{t("CPF/CNPJ")}</span><strong>{paymentSettings.recipient_document}</strong></div>
                ) : null}
                {paymentSettings?.payment_instructions ? (
                  <div className="student-finance-instructions">
                    <strong>{t("Orientações")}</strong>
                    <p>{paymentSettings.payment_instructions}</p>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="form-hint">{t("O professor ainda não cadastrou os dados para pagamento. Quando disponibilizar, eles aparecerão automaticamente aqui.")}</p>
            )}
            </div>
          </details>

          {data.profile?.active ? (
            <section className="feature-panel student-finance-plan">
              <div className="finance-section__heading">
                <div>
                  <h2>{t("Plano atual")}</h2>
                  <p className="form-hint">{t("Valor e vencimento cadastrados pelo professor.")}</p>
                </div>
                <span className="status-pill status-pill--active">{t("Ativo")}</span>
              </div>
              <div className="student-finance-plan__detail">
                <strong>{formatMoney(Number(data.profile.amount), data.profile.currency)}</strong>
                {data.profile.due_day ? <span>{t("Vencimento todo dia")} {data.profile.due_day}</span> : null}
              </div>
              {data.profile.payment_instructions ? (
                <div className="student-finance-instructions">
                  <strong>{t("Orientações de pagamento")}</strong>
                  <p>{data.profile.payment_instructions}</p>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="feature-panel student-finance-charges">
            <div className="finance-section__heading">
              <div>
                <h2>{t("Minhas cobranças")}</h2>
                <p className="form-hint">{chargeFilter === "future"
                  ? visibleFinanceRows.length + " de " + futureRows.length + " previsões/lançamentos futuros"
                  : visibleFinanceRows.length + " de " + charges.length + " lançamento(s)"}</p>
              </div>
              {chargeFilter!=="pending" ? (
                <span className="page-count">{chargeFilter==="future"?futureRows.length:charges.length}</span>
              ) : null}
            </div>
            {visibleFinanceRows.length ? (
              <>
              <div className="charge-list">
                {displayedFinanceRows.map(row => row.kind === "forecast" ? (
                  <article className="charge-row" key={row.key}>
                    <div className="charge-row__top">
                      <div className="charge-row__identity">
                        <strong>{t("Previsão de recorrência")}</strong>
                        <small>{t("Parcela ainda não lançada")}</small>
                      </div>
                      <strong className="charge-row__amount">{formatMoney(row.amount, row.currency)}</strong>
                    </div>
                    <div className="charge-row__meta">
                      <span>{t("Vencimento:")} {formatDate(row.dueDate)}</span>
                      <span className="status-pill status-pill--future">{t("Previsto")}</span>
                    </div>
                  </article>
                ) : (() => {
                  const charge = row.charge;
                  const state = chargeState(charge, today);
                  const payment = paymentsByCharge.get(charge.id);
                  return (
                    <article className="charge-row" key={row.key}>
                      <div className="charge-row__top">
                        <div className="charge-row__identity">
                          <strong>{t("Cobrança")}</strong>
                        </div>
                        <strong className="charge-row__amount">{formatMoney(Number(charge.amount), charge.currency)}</strong>
                      </div>
                      <div className="charge-row__meta">
                        <span>{t("Vencimento:")} {formatDate(charge.due_date)}</span>
                        <span className={"status-pill status-pill--" + (charge.status === "pending" && charge.due_date < today ? "pending" : state)}>
                          {t(charge.status === "pending" && charge.due_date < today ? "Vencida" : statusLabel(state))}
                        </span>
                      </div>
                      {payment ? (
                        <div className="student-finance-payment">
                          <strong>{t("Pagamento registrado")}</strong>
                          <span>{formatDate(payment.paid_at.slice(0, 10))} · {formatMoney(Number(payment.amount), charge.currency)}</span>
                          {payment.note ? <small>{payment.note}</small> : null}
                        </div>
                      ) : null}
                    </article>
                  );
                })())}
              </div>
              {chargeFilter === "future" && visibleFinanceRows.length > 6 ? (
                <button type="button" className="home-calendar__show-more"
                  onClick={() => setFutureRowsLimit((current) => current >= visibleFinanceRows.length ? 6 : Math.min(current + 6, visibleFinanceRows.length))}>
                  {futureRowsLimit >= visibleFinanceRows.length ? t("Ver menos") : t("Ver mais (") + (visibleFinanceRows.length - futureRowsLimit) + ")"}
                  <i className={"fa-solid " + (futureRowsLimit >= visibleFinanceRows.length ? "fa-chevron-up" : "fa-chevron-down")} aria-hidden="true"/>
                </button>
              ) : null}
              </>
            ) : (
              <div className="finance-empty">
                <EmptyState
                  icon="fa-receipt"
                  title={t(chargeFilter==="all" ? "Nenhuma cobrança registrada" : "Nenhuma cobrança nesta situação")}
                  description={t(chargeFilter==="all" ? "Quando houver um lançamento financeiro para sua conta, ele aparecerá aqui." : "Selecione outro indicador para consultar as demais cobranças.")}
                />
              </div>
            )}
          </section>
        </>
      ) : null}
    </section>
  );
}
