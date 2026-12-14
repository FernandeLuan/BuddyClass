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
import { getFinanceDashboard, type Charge, type FinanceData } from "../../../../features/finance/data";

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
    getFinanceDashboard,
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
  const { confirm, notify } = useFeedback();

  useEffect(() => {
    if (!studentId && activeStudents[0]) setStudentId(activeStudents[0].profile_id);
    if (studentId && !activeStudents.some((student) => student.profile_id === studentId)) {
      setStudentId(activeStudents[0]?.profile_id ?? "");
    }
  }, [activeStudents, studentId]);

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
          <div className="dashboard-metrics finance-overview" aria-label="Resumo financeiro">
            <button type="button" className={"metric-card metric-card--interactive" + (filter==="pending" ? " is-selected" : "")} aria-pressed={filter==="pending"} onClick={()=>{setFilter(current=>current==="pending"?"all":"pending");setDraftFilter(current=>current==="pending"?"all":"pending");}}>
              <span className="metric-card__top">
                <strong>{formatMoney(totals.pending, "BRL")}</strong>
              </span>
              <span>Em aberto</span>
            </button>
            <button type="button" className={"metric-card metric-card--interactive" + (filter==="overdue" ? " is-selected" : "")} aria-pressed={filter==="overdue"} onClick={()=>{setFilter(current=>current==="overdue"?"all":"overdue");setDraftFilter(current=>current==="overdue"?"all":"overdue");}}>
              <span className="metric-card__top">
                <strong>{formatMoney(totals.overdue, "BRL")}</strong>
              </span>
              <span>Em atraso</span>
            </button>
            <button type="button" className={"metric-card metric-card--interactive" + (filter==="paid" ? " is-selected" : "")} aria-pressed={filter==="paid"} onClick={()=>{setFilter(current=>current==="paid"?"all":"paid");setDraftFilter(current=>current==="paid"?"all":"paid");}}>
              <span className="metric-card__top">
                <strong>{formatMoney(totals.paid, "BRL")}</strong>
              </span>
              <span>Já pago</span>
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
