import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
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
  profile: { full_name: string; email: string; role: string } | null;
};
type FinanceData = { charges: Charge[]; students: FinanceStudent[] };
type ChargeFilter = "all" | ChargeStatus;

function localDateValue() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function formatMoney(amount: number, currency: string) {
  const code = currency.trim() || "BRL";
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: code }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${code}`;
  }
}

function formatDate(value: string) {
  return new Date(value + "T12:00:00").toLocaleDateString("pt-BR");
}

const filterOptions: { value: ChargeFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "pending", label: "Em aberto" },
  { value: "paid", label: "Pagas" },
  { value: "canceled", label: "Canceladas" },
];

export function FinancePage() {
  const { data, isLoading, error, refetch } = useCachedQuery<FinanceData>(
    "admin:finance",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const [chargesQuery, studentsQuery] = await Promise.all([
        supabase.from("charges").select("id,student_id,amount,currency,due_date,status,created_at").order("due_date", { ascending: true }),
        supabase.from("student_profiles")
          .select("profile_id,account_status,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,email,role)")
          .eq("profile.role", "student")
          .order("entry_date", { ascending: false }),
      ]);
      if (chargesQuery.error) throw chargesQuery.error;
      if (studentsQuery.error) throw studentsQuery.error;
      return {
        charges: (chargesQuery.data ?? []) as Charge[],
        students: (studentsQuery.data ?? []) as unknown as FinanceStudent[],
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
  const [saving, setSaving] = useState(false);
  const [busyChargeId, setBusyChargeId] = useState<string | null>(null);
  const { confirm, notify } = useFeedback();

  useEffect(() => {
    if (!studentId && activeStudents[0]) setStudentId(activeStudents[0].profile_id);
    if (studentId && !activeStudents.some((student) => student.profile_id === studentId)) {
      setStudentId(activeStudents[0]?.profile_id ?? "");
    }
  }, [activeStudents, studentId]);

  const totals = useMemo(() => charges.reduce(
    (result, charge) => {
      const value = Number(charge.amount) || 0;
      result[charge.status] += value;
      result.counts[charge.status] += 1;
      return result;
    },
    { pending: 0, paid: 0, canceled: 0, counts: { pending: 0, paid: 0, canceled: 0 } },
  ), [charges]);

  const visibleCharges = filter === "all" ? charges : charges.filter((charge) => charge.status === filter);
  const studentName = (id: string) => students.find((student) => student.profile_id === id)?.profile?.full_name ?? "Aluno não localizado";
  const studentEmail = (id: string) => students.find((student) => student.profile_id === id)?.profile?.email ?? "";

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
      description: `Registrar o recebimento de ${formatMoney(Number(charge.amount), charge.currency)} de ${studentName(charge.student_id)}?`,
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
      description: `A cobrança de ${formatMoney(Number(charge.amount), charge.currency)} para ${studentName(charge.student_id)} será cancelada. O registro permanecerá no histórico financeiro.`,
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
      notify("Cobrança cancelada.", "success");
    } catch (cause) {
      notify(describeSupabaseError("Cancelamento da cobrança", cause), "error");
    } finally {
      setBusyChargeId(null);
    }
  }

  const loadError = error ? describeSupabaseError("Financeiro", error) : "";

  return (
    <section className="feature-page">
      <PageTitle title="Financeiro" />
      <p className="page-intro">Registre cobranças por aluno e acompanhe o que está em aberto, pago ou cancelado.</p>
      {isLoading ? <ListSkeleton rows={3} /> : null}
      {!isLoading && loadError ? <p className="inline-error" role="alert">{loadError}</p> : null}

      {!isLoading && !loadError ? (
        <>
          <div className="finance-summary" aria-label="Resumo financeiro">
            <article className="finance-summary__card finance-summary__card--pending">
              <small>Em aberto · {totals.counts.pending}</small>
              <strong>{formatMoney(totals.pending, "BRL")}</strong>
            </article>
            <article className="finance-summary__card finance-summary__card--paid">
              <small>Recebido · {totals.counts.paid}</small>
              <strong>{formatMoney(totals.paid, "BRL")}</strong>
            </article>
            <article className="finance-summary__card">
              <small>Cancelado · {totals.counts.canceled}</small>
              <strong>{formatMoney(totals.canceled, "BRL")}</strong>
            </article>
          </div>

          <div className="finance-layout">
            <form className="feature-panel finance-form" onSubmit={createCharge}>
              <div className="finance-form__heading">
                <div><h2>Registrar cobrança</h2><p>Lançamento individual para um aluno ativo.</p></div>
                <span className="finance-form__icon" aria-hidden="true"><i className="fa-solid fa-file-invoice-dollar" /></span>
              </div>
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
              <Button type="submit" isLoading={saving} loadingLabel="Registrando..." disabled={activeStudents.length === 0 || !studentId || !amount || Number(amount.replace(",", ".")) <= 0 || !dueDate}>
                Registrar cobrança
              </Button>
            </form>

            <section className="feature-panel finance-charges" aria-labelledby="finance-charges-title">
              <div className="finance-section__heading">
                <div><h2 id="finance-charges-title">Cobranças</h2><p className="form-hint">{charges.length} lançamento(s) registrados</p></div>
              </div>
              <div className="finance-filters" role="group" aria-label="Filtrar cobranças">
                {filterOptions.map((option) => (
                  <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)}>
                    {option.label}
                  </button>
                ))}
              </div>
              {visibleCharges.length === 0 ? (
                <div className="finance-empty">
                  <EmptyState
                    icon="fa-receipt"
                    title={filter === "all" ? "Nenhuma cobrança registrada" : "Nenhuma cobrança neste filtro"}
                    description={filter === "all" ? "Use o formulário para registrar o primeiro lançamento individual." : "Não há cobranças com este status."}
                  />
                </div>
              ) : (
                <div className="charge-list">
                  {visibleCharges.map((charge) => (
                    <article className="charge-row" key={charge.id}>
                      <div className="charge-row__top">
                        <div className="charge-row__identity">
                          <strong>{studentName(charge.student_id)}</strong>
                          <small>{studentEmail(charge.student_id)}</small>
                        </div>
                        <strong className="charge-row__amount">{formatMoney(Number(charge.amount), charge.currency)}</strong>
                      </div>
                      <div className="charge-row__meta">
                        <span>Vencimento: {formatDate(charge.due_date)}</span>
                        <span className={`status-pill status-pill--${charge.status}`}>{charge.status === "pending" ? "Em aberto" : charge.status === "paid" ? "Pago" : "Cancelado"}</span>
                      </div>
                      {charge.status === "pending" ? (
                        <div className="charge-row__actions">
                          <button className="text-button" type="button" onClick={() => void confirmPayment(charge)} disabled={busyChargeId !== null}>
                            <i className="fa-solid fa-check" aria-hidden="true" />
                            {busyChargeId === charge.id ? "Processando..." : "Confirmar pagamento"}
                          </button>
                          <button className="text-button text-button--danger" type="button" onClick={() => void cancelCharge(charge)} disabled={busyChargeId !== null}>Cancelar cobrança</button>
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </section>
  );
}
