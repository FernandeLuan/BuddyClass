import { useEffect, useMemo, useState, type FormEvent } from "react";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { Modal } from "../../../../components/ui/Modal";
import { FormModal } from "../../../../components/ui/FormModal";
import { FilterModal } from "../../../../components/ui/FilterModal";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { cancelChargeRecord, confirmChargePayment, createChargeWithRecurrence, deactivateBillingSchedule, getFinanceDashboard, getUpcomingBillingDates, getUnmaterializedBillingForecasts, updatePendingCharge, updateBillingSchedule, type AdminBillingSchedule, type Charge, type FinanceData } from "../../../../features/finance/data";

type ChargeFilter = "all" | "overdue" | "pending" | "future" | "paid" | "canceled";
type ChargeState = Exclude<ChargeFilter, "all">;
type RecurrenceFrequency = "one_time" | "weekly" | "biweekly" | "monthly" | "custom";
type FinanceListRow =
  | { kind: "charge"; key: string; studentId: string; dueDate: string; amount: number; currency: string; charge: Charge }
  | { kind: "forecast"; key: string; studentId: string; dueDate: string; amount: number; currency: string; scheduleId: string };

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
    getFinanceDashboard,
    30_000,
  );

  const charges = data?.charges ?? [];
  const students = data?.students ?? [];
  const activeStudents = students.filter((student) => student.account_status === "active" && student.profile);
  const activeScheduleIds = new Set((data?.billingSchedules ?? []).filter((schedule) => schedule.active).map((schedule) => schedule.id));
  const [studentId, setStudentId] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(localDateValue);
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>("one_time");
  const [customIntervalDays, setCustomIntervalDays] = useState("30");
  const [filter, setFilter] = useState<ChargeFilter>("pending");
  const [draftFilter, setDraftFilter] = useState<ChargeFilter>("pending");
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyChargeId, setBusyChargeId] = useState<string | null>(null);
  const [selectedCharge, setSelectedCharge] = useState<Charge | null>(null);
  const [editingCharge, setEditingCharge] = useState<Charge | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<AdminBillingSchedule | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editFrequency, setEditFrequency] = useState<"weekly" | "biweekly" | "monthly" | "custom">("monthly");
  const [editCustomIntervalDays, setEditCustomIntervalDays] = useState("30");
  const [editNextDueDate, setEditNextDueDate] = useState(localDateValue());
  const [savingEdit, setSavingEdit] = useState(false);
  const { confirm, notify } = useFeedback();

  useEffect(() => {
    if (!studentId && activeStudents[0]) setStudentId(activeStudents[0].profile_id);
    if (studentId && !activeStudents.some((student) => student.profile_id === studentId)) {
      setStudentId(activeStudents[0]?.profile_id ?? "");
    }
  }, [activeStudents, studentId]);

  const today = localDateValue();
  const paymentState = (charge: Charge): ChargeState => {
    if (charge.status !== "pending") return charge.status;
    if (charge.due_date < today) return "overdue";
    if (charge.due_date.slice(0, 7) !== today.slice(0, 7)) return "future";
    return "pending";
  };
  const futureForecasts = useMemo(
    () => getUnmaterializedBillingForecasts(data?.billingSchedules ?? [], charges, 12),
    [data?.billingSchedules, charges],
  );
  const totals = useMemo(() => {
    const result = charges.reduce(
      (totalsByState, charge) => {
        const value = Number(charge.amount) || 0;
        const state = paymentState(charge);
        totalsByState[state] += value;
        totalsByState.counts[state] += 1;
        return totalsByState;
      },
      {
        pending: 0,
        future: 0,
        overdue: 0,
        paid: 0,
        canceled: 0,
        counts: { pending: 0, future: 0, overdue: 0, paid: 0, canceled: 0 },
      },
    );
    for (const forecast of futureForecasts) {
      result.future += forecast.amount;
      result.counts.future += 1;
    }
    return result;
  }, [charges, today, futureForecasts]);

  const studentName = (id: string) => students.find((student) => student.profile_id === id)?.profile?.full_name ?? "Aluno não localizado";
  const scheduleById = new Map<string, AdminBillingSchedule>(
    (data?.billingSchedules ?? []).map((schedule) => [schedule.id, schedule] as const),
  );
  const futureRows: FinanceListRow[] = [
    ...charges
      .filter((charge) => paymentState(charge) === "future")
      .map((charge) => ({
        kind: "charge" as const,
        key: charge.id,
        studentId: charge.student_id,
        dueDate: charge.due_date,
        amount: Number(charge.amount) || 0,
        currency: charge.currency,
        charge,
      })),
    ...futureForecasts.flatMap((forecast) => {
      const schedule = scheduleById.get(forecast.schedule_id);
      return schedule ? [{
        kind: "forecast" as const,
        key: forecast.id,
        studentId: schedule.student_id,
        dueDate: forecast.due_date,
        amount: forecast.amount,
        currency: forecast.currency,
        scheduleId: forecast.schedule_id,
      }] : [];
    }),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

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
      const rank: Record<ChargeFilter, number> = { overdue: 0, pending: 1, future: 2, paid: 3, canceled: 4, all: 5 };
      const stateDifference = rank[paymentState(a)] - rank[paymentState(b)];
      if (stateDifference !== 0) return stateDifference;
      if (paymentState(a) === "overdue" || paymentState(a) === "pending" || paymentState(a) === "future") {
        return a.due_date.localeCompare(b.due_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });

  const term = search.trim().toLocaleLowerCase("pt-BR");
  const visibleFutureRows = futureRows.filter((row) => [
    studentName(row.studentId),
    formatMoney(row.amount, row.currency),
    formatDate(row.dueDate),
  ].some((value) => value.toLocaleLowerCase("pt-BR").includes(term)));
  const visibleFinanceRows: FinanceListRow[] = filter === "future"
    ? visibleFutureRows
    : visibleCharges.map((charge) => ({
        kind: "charge" as const,
        key: charge.id,
        studentId: charge.student_id,
        dueDate: charge.due_date,
        amount: Number(charge.amount) || 0,
        currency: charge.currency,
        charge,
      }));

  const forecastDateCount = (data?.billingSchedules ?? []).reduce(
    (total, schedule) => total + getUpcomingBillingDates(schedule, 12).length,
    0,
  );

  const filterOptions: { value: ChargeFilter; label: string; count: number }[] = [
    { value: "all", label: "Todas", count: charges.length },
    { value: "overdue", label: "Em atraso", count: overdueCount },
    { value: "pending", label: "Em aberto", count: unpaidCount },
    { value: "future", label: "Futuras", count: totals.counts.future },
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
    setRecurrence("one_time");
    setCustomIntervalDays("30");
    setCreateOpen(true);
  }

  async function createCharge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const parsedAmount = Number(amount.replace(",", "."));
    const parsedInterval = Number(customIntervalDays);
    if (
      !studentId ||
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0 ||
      !dueDate ||
      (recurrence === "custom" && (!Number.isInteger(parsedInterval) || parsedInterval < 1 || parsedInterval > 365))
    ) {
      notify("Selecione um aluno ativo, informe um valor e vencimento válidos e confira a recorrência.", "warning");
      return;
    }
    setSaving(true);
    try {
      await createChargeWithRecurrence({
        studentId,
        amount: parsedAmount,
        dueDate,
        frequency: recurrence,
        customIntervalDays: recurrence === "custom" ? parsedInterval : null,
      });
      setCreateOpen(false);
      setAmount("");
      setDueDate(localDateValue());
      setRecurrence("one_time");
      setCustomIntervalDays("30");
      invalidateCachedQueries("admin:finance");
      await refetch();
      notify(
        recurrence === "one_time"
          ? "Cobrança registrada."
          : "Recorrência configurada. As 12 próximas datas já aparecem como previsão; cada cobrança real será lançada no vencimento.",
        "success",
      );
    } catch (cause) {
      notify(describeSupabaseError("Registro da cobrança", cause), "error");
    } finally {
      setSaving(false);
    }
  }

  function openChargeEditor(charge: Charge) {
    setEditAmount(String(Number(charge.amount)));
    setEditDueDate(charge.due_date);
    setSelectedCharge(null);
    setEditingCharge(charge);
  }

  function openScheduleEditor(schedule: AdminBillingSchedule) {
    setEditAmount(String(Number(schedule.amount)));
    setEditFrequency(schedule.frequency);
    setEditCustomIntervalDays(String(schedule.custom_interval_days ?? 30));
    setEditNextDueDate(schedule.next_due_date);
    setSelectedCharge(null);
    setEditingSchedule(schedule);
  }

  async function saveChargeEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingCharge || savingEdit) return;
    const parsedAmount = Number(editAmount.replace(",", "."));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !editDueDate) {
      notify("Informe um valor e uma data de vencimento válidos.", "warning");
      return;
    }
    setSavingEdit(true);
    try {
      await updatePendingCharge({ chargeId: editingCharge.id, amount: parsedAmount, dueDate: editDueDate });
      setEditingCharge(null);
      invalidateCachedQueries("admin:finance");
      await refetch();
      notify("Cobrança atualizada. O histórico de pagamentos não foi alterado.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Edição da cobrança", cause), "error");
    } finally {
      setSavingEdit(false);
    }
  }

  async function saveScheduleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingSchedule || savingEdit) return;
    const parsedAmount = Number(editAmount.replace(",", "."));
    const parsedInterval = Number(editCustomIntervalDays);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !editNextDueDate
      || (editFrequency === "custom" && (!Number.isInteger(parsedInterval) || parsedInterval < 1 || parsedInterval > 365))) {
      notify("Confira o valor, a próxima data e a frequência selecionada.", "warning");
      return;
    }
    setSavingEdit(true);
    try {
      await updateBillingSchedule({
        scheduleId: editingSchedule.id,
        amount: parsedAmount,
        nextDueDate: editNextDueDate,
        frequency: editFrequency,
        customIntervalDays: editFrequency === "custom" ? parsedInterval : null,
      });
      setEditingSchedule(null);
      invalidateCachedQueries("admin:finance");
      await refetch();
      notify("Recorrência atualizada. Cobranças já registradas foram preservadas.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Edição da recorrência", cause), "error");
    } finally {
      setSavingEdit(false);
    }
  }

  async function cancelRecurringSchedule(charge: Charge) {
    if (!charge.schedule_id || busyChargeId) return;
    const confirmed = await confirm({
      title: "Cancelar recorrência?",
      description: "As próximas cobranças automáticas para " + studentName(charge.student_id) + " deixarão de ser geradas. O histórico e as cobranças já registradas serão preservados.",
      confirmLabel: "Cancelar recorrência",
      tone: "danger",
      icon: "fa-repeat",
    });
    if (!confirmed) return;
    setBusyChargeId(charge.id);
    try {
      await deactivateBillingSchedule(charge.schedule_id);
      invalidateCachedQueries("admin:finance");
      await refetch();
      setSelectedCharge(null);
      notify("Recorrência cancelada. As cobranças existentes foram preservadas.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Cancelamento da recorrência", cause), "error");
    } finally {
      setBusyChargeId(null);
    }
  }

  async function confirmPayment(charge: Charge) {
    if (busyChargeId) return;
    setBusyChargeId(charge.id);
    try {
      await confirmChargePayment(charge.id);
      invalidateCachedQueries("admin:finance");
      await refetch();
      setSelectedCharge(null);
      notify("Pagamento confirmado e registrado no histórico.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Confirmação do pagamento", cause), "error");
    } finally {
      setBusyChargeId(null);
    }
  }

  async function cancelCharge(charge: Charge) {
    if (busyChargeId) return;
    setBusyChargeId(charge.id);
    try {
      await cancelChargeRecord(charge.id);
      invalidateCachedQueries("admin:finance");
      await refetch();
      setSelectedCharge(null);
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
          <div className="dashboard-metrics finance-overview" aria-label="Resumo financeiro">
            <button type="button" className={"metric-card metric-card--interactive" + (filter==="pending" ? " is-selected" : "")} aria-pressed={filter==="pending"} onClick={()=>{setFilter(current=>current==="pending"?"all":"pending");setDraftFilter(current=>current==="pending"?"all":"pending");}}>
              <span className="metric-card__top">
                <strong className="finance-overview__value finance-overview__value--pending">{formatMoney(totals.pending, "BRL")}</strong>
              </span>
              <span>Em aberto</span>
            </button>
            <button type="button" className={"metric-card metric-card--interactive" + (filter==="overdue" ? " is-selected" : "")} aria-pressed={filter==="overdue"} onClick={()=>{setFilter(current=>current==="overdue"?"all":"overdue");setDraftFilter(current=>current==="overdue"?"all":"overdue");}}>
              <span className="metric-card__top">
                <strong className="finance-overview__value finance-overview__value--overdue">{formatMoney(totals.overdue, "BRL")}</strong>
              </span>
              <span>Em atraso</span>
            </button>
            <button type="button" className={"metric-card metric-card--interactive" + (filter==="paid" ? " is-selected" : "")} aria-pressed={filter==="paid"} onClick={()=>{setFilter(current=>current==="paid"?"all":"paid");setDraftFilter(current=>current==="paid"?"all":"paid");}}>
              <span className="metric-card__top">
                <strong className="finance-overview__value finance-overview__value--paid">{formatMoney(totals.paid, "BRL")}</strong>
              </span>
              <span>Já pago</span>
            </button>
            <button type="button" className={"metric-card metric-card--interactive" + (filter==="future" ? " is-selected" : "")} aria-pressed={filter==="future"} onClick={()=>{setFilter(current=>current==="future"?"all":"future");setDraftFilter(current=>current==="future"?"all":"future");}}>
              <span className="metric-card__top">
                <strong className="finance-overview__value finance-overview__value--future">{formatMoney(totals.future, "BRL")}</strong>
              </span>
              <span>Futuras</span>
            </button>
          </div>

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

          {filter !== "future" && data?.billingSchedules.length ? (
            <section className="feature-panel finance-forecast" aria-labelledby="finance-forecast-title">
              <div className="directory-list-heading">
                <div>
                  <h2 id="finance-forecast-title">Próximos vencimentos previstos</h2>
                  <p className="form-hint">Os 12 próximos lançamentos de cada recorrência. Eles só viram cobranças em aberto na data de vencimento.</p>
                </div>
                <span className="page-count">{forecastDateCount}</span>
              </div>
              <div className="finance-forecast__schedules">
                {data.billingSchedules.map((schedule) => {
                  const dates = getUpcomingBillingDates(schedule, 12);
                  const frequencyLabel = schedule.frequency === "weekly"
                    ? "Semanal"
                    : schedule.frequency === "biweekly"
                      ? "Quinzenal"
                      : schedule.frequency === "monthly"
                        ? "Mensal"
                        : "A cada " + (schedule.custom_interval_days ?? "—") + " dias";
                  return (
                    <details className="finance-forecast__schedule" key={schedule.id}>
                      <summary>
                        <span>
                          <strong>{studentName(schedule.student_id)}</strong>
                          <small>{frequencyLabel} · {dates.length} datas previstas</small>
                        </span>
                        <strong>{formatMoney(Number(schedule.amount), schedule.currency)}</strong>
                        <i className="fa-solid fa-chevron-down" aria-hidden="true"/>
                      </summary>
                      <ol className="finance-forecast__dates">
                        {dates.map((date, index) => (
                          <li key={date + "-" + index}>
                            <span>Parcela {String(index + 1).padStart(2, "0")}</span>
                            <time dateTime={date}>{formatDate(date)}</time>
                            <span className="status-pill status-pill--future">Previsto</span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="feature-panel finance-charges" aria-labelledby="finance-charges-title">
            <div className="directory-list-heading">
              <div>
                <h2 id="finance-charges-title">{filter === "pending" ? "Cobranças em aberto" : filter === "overdue" ? "Cobranças em atraso" : filter === "future" ? "Cobranças futuras e previstas" : filter === "paid" ? "Cobranças pagas" : filter === "canceled" ? "Cobranças canceladas" : "Cobranças registradas"}</h2>
                <p className="form-hint">{filter === "future"
                  ? visibleFinanceRows.length + " de " + futureRows.length + " previsões/lançamentos futuros"
                  : visibleFinanceRows.length + " de " + charges.length + " lançamento(s)"}</p>
              </div>
              <span className="page-count">{filter === "future" ? futureRows.length : charges.length}</span>
            </div>

            {visibleFinanceRows.length === 0 ? (
              <div className="finance-empty">
                <EmptyState
                  icon={search || filter !== "all" ? "fa-filter-circle-xmark" : "fa-receipt"}
                  title={search || filter !== "all" ? "Nenhuma cobrança encontrada" : "Nenhuma cobrança registrada"}
                  description={search || filter !== "all" ? "Ajuste a busca ou selecione outra situação no filtro." : "Use o botão + para registrar a primeira cobrança individual."}
                />
              </div>
            ) : (
              <div className="charge-list">
                {visibleFinanceRows.map((row) => row.kind === "charge" ? (
                  <button
                    type="button"
                    className="charge-row charge-row--interactive"
                    key={row.key}
                    onClick={() => setSelectedCharge(row.charge)}
                    disabled={busyChargeId !== null}
                    aria-label={"Abrir cobrança de " + studentName(row.studentId) + ", " + formatMoney(row.amount, row.currency)}
                  >
                    <span className="charge-row__top">
                      <span className="charge-row__identity">
                        <strong>{studentName(row.studentId)}</strong>
                      </span>
                      <strong className="charge-row__amount">{formatMoney(row.amount, row.currency)}</strong>
                    </span>
                    <span className="charge-row__meta">
                      <span>Vencimento: {formatDate(row.dueDate)}</span>
                      <span className={"status-pill status-pill--" + (paymentState(row.charge) === "overdue" ? "pending" : paymentState(row.charge) === "future" ? "future" : row.charge.status)}>
                        {paymentState(row.charge) === "overdue" ? "Em atraso" : paymentState(row.charge) === "pending" ? "Em aberto" : paymentState(row.charge) === "future" ? "Futuro" : row.charge.status === "paid" ? "Já pago" : "Cancelado"}
                      </span>
                      {row.charge.schedule_id && activeScheduleIds.has(row.charge.schedule_id) ? <span className="status-pill status-pill--active"><i className="fa-solid fa-repeat" aria-hidden="true"/> Recorrente</span> : null}
                      <i className="fa-solid fa-chevron-right charge-row__chevron" aria-hidden="true"/>
                    </span>
                  </button>
                ) : (
                  <article className="charge-row" key={row.key}>
                    <div className="charge-row__top">
                      <div className="charge-row__identity">
                        <strong>{studentName(row.studentId)}</strong>
                        <small>Parcela prevista da recorrência</small>
                      </div>
                      <strong className="charge-row__amount">{formatMoney(row.amount, row.currency)}</strong>
                    </div>
                    <div className="charge-row__meta">
                      <span>Vencimento: {formatDate(row.dueDate)}</span>
                      <span className="status-pill status-pill--future">Previsto</span>
                      <span className="status-pill status-pill--active"><i className="fa-solid fa-repeat" aria-hidden="true"/> Recorrente</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}

      {selectedCharge && !editingCharge && !editingSchedule ? (
        <Modal
          title="Detalhes da cobrança"
          description={studentName(selectedCharge.student_id)}
          eyebrow="FINANCEIRO"
          icon="fa-wallet"
          className="directory-detail-modal"
          onClose={() => { if (!busyChargeId) setSelectedCharge(null); }}
          closeOnBackdrop={!busyChargeId}
          footer={
            selectedCharge.status === "pending" ? (
              <>
                <Button
                  type="button"
                  variant="danger"
                  isLoading={busyChargeId === selectedCharge.id}
                  loadingLabel="Recusando..."
                  disabled={busyChargeId !== null}
                  onClick={() => void cancelCharge(selectedCharge)}
                >
                  Recusar
                </Button>
                <Button
                  type="button"
                  isLoading={busyChargeId === selectedCharge.id}
                  loadingLabel="Aprovando..."
                  disabled={busyChargeId !== null}
                  onClick={() => void confirmPayment(selectedCharge)}
                >
                  Aprovar
                </Button>
              </>
            ) : (
              <Button type="button" variant="secondary" onClick={() => setSelectedCharge(null)}>Fechar</Button>
            )
          }
        >
          <div className="directory-detail">
            <div><span>Aluno</span><strong>{studentName(selectedCharge.student_id)}</strong></div>
            <div><span>Valor</span><strong>{formatMoney(Number(selectedCharge.amount),selectedCharge.currency)}</strong></div>
            <div><span>Vencimento</span><strong>{formatDate(selectedCharge.due_date)}</strong></div>
            <div><span>Situação</span><strong>{paymentState(selectedCharge)==="overdue"?"Em atraso":paymentState(selectedCharge)==="pending"?"Em aberto":paymentState(selectedCharge)==="future"?"Futuro":selectedCharge.status==="paid"?"Já pago":"Cancelado"}</strong></div>
            {selectedCharge.schedule_id && activeScheduleIds.has(selectedCharge.schedule_id) ? (
              <div><span>Recorrência</span><strong>Ativa</strong></div>
            ) : null}
          </div>
          {selectedCharge.status === "pending" ? (
            <button className="text-button finance-detail__cancel-recurrence" type="button"
              onClick={() => openChargeEditor(selectedCharge)} disabled={busyChargeId !== null}>
              <i className="fa-solid fa-pen" aria-hidden="true"/> Editar cobrança
            </button>
          ) : null}
          {selectedCharge.schedule_id && activeScheduleIds.has(selectedCharge.schedule_id) ? (
            <>
              {(() => {
                const schedule = data?.billingSchedules.find((item) => item.id === selectedCharge.schedule_id);
                return schedule ? (
                  <button className="text-button finance-detail__cancel-recurrence" type="button"
                    onClick={() => openScheduleEditor(schedule)} disabled={busyChargeId !== null}>
                    <i className="fa-solid fa-repeat" aria-hidden="true"/> Editar recorrência
                  </button>
                ) : null;
              })()}
              <button className="text-button text-button--danger finance-detail__cancel-recurrence" type="button"
                onClick={() => void cancelRecurringSchedule(selectedCharge)} disabled={busyChargeId !== null}>
                <i className="fa-solid fa-repeat" aria-hidden="true"/> Cancelar recorrência
              </button>
            </>
          ) : null}
        </Modal>
      ) : null}

      {editingCharge ? (
        <FormModal
          title="Editar cobrança"
          description="Altere somente este lançamento em aberto. Se estiver ligado a uma recorrência, as próximas cobranças não serão modificadas."
          eyebrow="FINANCEIRO"
          icon="fa-pen-to-square"
          className="directory-create-modal"
          formId="edit-charge-form"
          onSubmit={saveChargeEdit}
          onClose={() => { if (!savingEdit) setEditingCharge(null); }}
          isSaving={savingEdit}
          loadingLabel="Salvando..."
          submitLabel="Salvar alterações"
          disabledSubmit={!editAmount || Number(editAmount.replace(",", ".")) <= 0 || !editDueDate}
        >
          <FormField label="Valor da cobrança" htmlFor="charge-edit-amount">
            <div className="finance-amount-field">
              <span>R$</span>
              <input id="charge-edit-amount" type="number" min="0.01" step="0.01" value={editAmount} onChange={(event) => setEditAmount(event.target.value)} required/>
            </div>
          </FormField>
          <FormField label="Data de vencimento" htmlFor="charge-edit-due-date">
            <input id="charge-edit-due-date" type="date" value={editDueDate} onChange={(event) => setEditDueDate(event.target.value)} required/>
          </FormField>
        </FormModal>
      ) : null}

      {editingSchedule ? (
        <FormModal
          title="Editar recorrência"
          description="As alterações serão aplicadas às próximas cobranças geradas. Lançamentos existentes e pagamentos confirmados permanecem iguais."
          eyebrow="FINANCEIRO"
          icon="fa-repeat"
          className="directory-create-modal"
          formId="edit-billing-schedule-form"
          onSubmit={saveScheduleEdit}
          onClose={() => { if (!savingEdit) setEditingSchedule(null); }}
          isSaving={savingEdit}
          loadingLabel="Salvando..."
          submitLabel="Salvar recorrência"
          disabledSubmit={!editAmount || Number(editAmount.replace(",", ".")) <= 0 || !editNextDueDate
            || (editFrequency === "custom" && (!Number.isInteger(Number(editCustomIntervalDays)) || Number(editCustomIntervalDays) < 1 || Number(editCustomIntervalDays) > 365))}
        >
          <FormField label="Valor por cobrança" htmlFor="billing-schedule-edit-amount">
            <div className="finance-amount-field">
              <span>R$</span>
              <input id="billing-schedule-edit-amount" type="number" min="0.01" step="0.01" value={editAmount} onChange={(event) => setEditAmount(event.target.value)} required/>
            </div>
          </FormField>
          <FormField label="Próximo vencimento" htmlFor="billing-schedule-edit-next-date">
            <input id="billing-schedule-edit-next-date" type="date" min={today} value={editNextDueDate} onChange={(event) => setEditNextDueDate(event.target.value)} required/>
          </FormField>
          <FormField label="Frequência" htmlFor="billing-schedule-edit-frequency">
            <select id="billing-schedule-edit-frequency" value={editFrequency} onChange={(event) => setEditFrequency(event.target.value as typeof editFrequency)}>
              <option value="weekly">Semanal</option>
              <option value="biweekly">Quinzenal</option>
              <option value="monthly">Mensal</option>
              <option value="custom">Intervalo personalizado</option>
            </select>
          </FormField>
          {editFrequency === "custom" ? (
            <FormField label="Intervalo em dias" htmlFor="billing-schedule-edit-interval">
              <input id="billing-schedule-edit-interval" type="number" min="1" max="365" step="1" value={editCustomIntervalDays} onChange={(event) => setEditCustomIntervalDays(event.target.value)} required/>
            </FormField>
          ) : null}
        </FormModal>
      ) : null}

      {createOpen ? (
        <FormModal
          title="Registrar cobrança"
          description="Lançamento individual ou recorrente para um aluno ativo."
          eyebrow="FINANCEIRO"
          icon="fa-file-invoice-dollar"
          className="directory-create-modal"
          formId="create-charge-form"
          onSubmit={createCharge}
          onClose={() => { if (!saving) setCreateOpen(false); }}
          isSaving={saving}
          loadingLabel="Registrando..."
          submitLabel="Registrar cobrança"
          disabledSubmit={activeStudents.length === 0 || !studentId || !amount || Number(amount.replace(",", ".")) <= 0 || !dueDate || (recurrence === "custom" && (!Number.isInteger(Number(customIntervalDays)) || Number(customIntervalDays) < 1 || Number(customIntervalDays) > 365))}
        >
          <FormField label="Aluno" htmlFor="charge-student">
            <select id="charge-student" value={studentId} onChange={(event) => setStudentId(event.target.value)} required disabled={activeStudents.length === 0}>
              <option value="">Selecione um aluno</option>
              {activeStudents.map((student) => <option key={student.profile_id} value={student.profile_id}>{student.profile?.full_name ?? "Aluno"}</option>)}
            </select>
          </FormField>
          <FormField label="Valor da cobrança" htmlFor="charge-amount">
            <div className="finance-amount-field">
              <span>R$</span>
              <input id="charge-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} required/>
            </div>
          </FormField>
          <FormField label="Data de vencimento" htmlFor="charge-due-date">
            <input id="charge-due-date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required/>
          </FormField>
          <FormField label="Recorrência" htmlFor="charge-recurrence">
            <select id="charge-recurrence" value={recurrence} onChange={(event) => setRecurrence(event.target.value as RecurrenceFrequency)}>
              <option value="one_time">Cobrança única</option>
              <option value="weekly">Semanal</option>
              <option value="biweekly">Quinzenal</option>
              <option value="monthly">Mensal</option>
              <option value="custom">Intervalo personalizado</option>
            </select>
          </FormField>
          {recurrence === "custom" ? (
            <FormField label="Repetir a cada quantos dias?" htmlFor="charge-custom-interval">
              <input id="charge-custom-interval" type="number" min="1" max="365" step="1" value={customIntervalDays} onChange={(event) => setCustomIntervalDays(event.target.value)} required/>
            </FormField>
          ) : null}
          {recurrence !== "one_time" ? (
            <p className="form-hint">A primeira cobrança será registrada na data escolhida. As 12 próximas datas ficam visíveis como previsão; cada cobrança real será criada somente quando chegar ao vencimento. A recorrência continua até você cancelá-la.</p>
          ) : null}
          {activeStudents.length === 0 ? <p className="form-hint">Não há alunos ativos para receber uma cobrança. Cadastre ou reative um aluno na área Alunos.</p> : null}
        </FormModal>
      ) : null}
    </section>
  );
}
