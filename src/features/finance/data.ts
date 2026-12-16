import { supabase } from "../../lib/supabase";

export type ChargeStatus = "pending" | "paid" | "canceled";
export type Charge = {
  id: string;
  student_id: string;
  schedule_id: string | null;
  amount: number;
  currency: string;
  due_date: string;
  status: ChargeStatus;
  created_at: string;
};
export type FinanceStudent = {
  profile_id: string;
  account_status: "invited" | "active" | "inactive";
  profile: { full_name: string; role: string } | null;
};
export type PaymentSettings = {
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
export type BillingScheduleFrequency = "weekly" | "biweekly" | "monthly" | "custom";
export type BillingScheduleForecast = {
  amount: number;
  currency: string;
  frequency: BillingScheduleFrequency;
  custom_interval_days: number | null;
  next_due_date: string;
  billing_day: number;
};

export type AdminBillingSchedule = BillingScheduleForecast & {
  id: string;
  student_id: string;
  active: boolean;
};

/** Returns the next N expected due dates without creating financial charge records. */
export function getUpcomingBillingDates(schedule: BillingScheduleForecast, count = 12): string[] {
  const dates: string[] = [];
  let current = schedule.next_due_date;
  const formatDateKey = (date: Date) => [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");

  for (let index = 0; index < Math.max(0, Math.floor(count)); index += 1) {
    dates.push(current);
    const [year, month, day] = current.split("-").map(Number);

    if (schedule.frequency === "weekly" || schedule.frequency === "biweekly" || schedule.frequency === "custom") {
      const interval = schedule.frequency === "weekly"
        ? 7
        : schedule.frequency === "biweekly"
          ? 14
          : schedule.custom_interval_days ?? 0;
      if (interval < 1 || interval > 365) break;
      current = formatDateKey(new Date(Date.UTC(year, month - 1, day + interval)));
      continue;
    }

    const nextMonth = new Date(Date.UTC(year, month, 1));
    const targetYear = nextMonth.getUTCFullYear();
    const targetMonth = nextMonth.getUTCMonth();
    const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const billingDay = Math.min(Math.max(1, schedule.billing_day || day), lastDay);
    current = [
      targetYear,
      String(targetMonth + 1).padStart(2, "0"),
      String(billingDay).padStart(2, "0"),
    ].join("-");
  }

  return dates;
}
export type FinanceData = {
  charges: Charge[];
  students: FinanceStudent[];
  billingSchedules: AdminBillingSchedule[];
};
export type PaymentSettingsData = {
  paymentSettings: PaymentSettings | null;
  paymentSettingsUnavailable: boolean;
};

function requireSupabase() {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  return supabase;
}

export async function getFinanceDashboard(): Promise<FinanceData> {
  const client = requireSupabase();
  const [chargesQuery, studentsQuery, schedulesQuery] = await Promise.all([
    client.from("charges")
      .select("id,student_id,schedule_id,amount,currency,due_date,status,created_at")
      .order("due_date", { ascending: true }),
    client.from("student_profiles")
      .select("profile_id,account_status,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,role)")
      .eq("profile.role", "student").order("entry_date", { ascending: false }),
    client.from("billing_schedules")
      .select("id,student_id,amount,currency,frequency,custom_interval_days,next_due_date,billing_day,active")
      .eq("active", true),
  ]);
  if (chargesQuery.error) throw chargesQuery.error;
  if (studentsQuery.error) throw studentsQuery.error;
  if (schedulesQuery.error) throw schedulesQuery.error;
  return {
    charges: (chargesQuery.data ?? []) as Charge[],
    students: (studentsQuery.data ?? []) as unknown as FinanceStudent[],
    billingSchedules: (schedulesQuery.data ?? []) as AdminBillingSchedule[],
  };
}

export async function getPaymentSettings(): Promise<PaymentSettingsData> {
  const client = requireSupabase();
  const result = await client.from("payment_settings")
    .select("id,recipient_name,recipient_document,pix_key,pix_key_type,bank_name,bank_code,bank_branch,bank_account,bank_account_digit,bank_account_type,payment_instructions")
    .eq("id", 1)
    .maybeSingle();
  const code = (result.error as { code?: string } | null)?.code;
  if (result.error && code !== "PGRST205" && code !== "42P01") throw result.error;
  return {
    paymentSettings: (result.data ?? null) as PaymentSettings | null,
    paymentSettingsUnavailable: Boolean(result.error),
  };
}

export type PaymentSettingsInput = Omit<PaymentSettings, "id">;

export async function savePaymentSettings(input: PaymentSettingsInput): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("payment_settings").upsert({
    id: 1,
    ...input,
    updated_at: new Date().toISOString(),
  }, { onConflict: "id" });
  if (error) throw error;
}

export type ChargeRecurrenceFrequency = "one_time" | "weekly" | "biweekly" | "monthly" | "custom";

export type CreateChargeWithRecurrenceInput = {
  studentId: string;
  amount: number;
  dueDate: string;
  frequency: ChargeRecurrenceFrequency;
  customIntervalDays?: number | null;
};

export async function createChargeWithRecurrence(input: CreateChargeWithRecurrenceInput): Promise<void> {
  const { error } = await requireSupabase().rpc("create_charge_with_recurrence", {
    p_student_id: input.studentId,
    p_amount: input.amount,
    p_due_date: input.dueDate,
    p_frequency: input.frequency === "one_time" ? null : input.frequency,
    p_custom_interval_days: input.frequency === "custom" ? input.customIntervalDays ?? null : null,
  });
  if (error) throw error;
}

export async function updatePendingCharge(input: {
  chargeId: string;
  amount: number;
  dueDate: string;
}): Promise<void> {
  const { error } = await requireSupabase().rpc("update_pending_charge", {
    p_charge_id: input.chargeId,
    p_amount: input.amount,
    p_due_date: input.dueDate,
  });
  if (error) throw error;
}

export async function updateBillingSchedule(input: {
  scheduleId: string;
  amount: number;
  nextDueDate: string;
  frequency: "weekly" | "biweekly" | "monthly" | "custom";
  customIntervalDays?: number | null;
}): Promise<void> {
  const { error } = await requireSupabase().rpc("update_billing_schedule", {
    p_schedule_id: input.scheduleId,
    p_amount: input.amount,
    p_next_due_date: input.nextDueDate,
    p_frequency: input.frequency,
    p_custom_interval_days: input.frequency === "custom" ? input.customIntervalDays ?? null : null,
  });
  if (error) throw error;
}

export async function deactivateBillingSchedule(scheduleId: string): Promise<void> {
  const { error } = await requireSupabase().from("billing_schedules")
    .update({ active: false })
    .eq("id", scheduleId)
    .eq("active", true);
  if (error) throw error;
}

export async function confirmChargePayment(chargeId: string, note: string | null = null): Promise<void> {
  const { error } = await requireSupabase().rpc("confirm_charge_payment", {
    p_charge_id: chargeId,
    p_note: note,
  });
  if (error) throw error;
}

export async function cancelChargeRecord(chargeId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("cancel_charge", { p_charge_id: chargeId });
  if (error) throw error;
}


export type StudentChargeStatus = "pending" | "paid" | "canceled";
export type StudentCharge = {
  id: string;
  amount: number;
  currency: string;
  due_date: string;
  status: StudentChargeStatus;
  created_at: string;
};
export type PaymentRecord = {
  id: string;
  charge_id: string;
  amount: number;
  paid_at: string;
  note: string | null;
};
export type BillingProfile = {
  amount: number;
  currency: string;
  due_day: number | null;
  payment_instructions: string | null;
  active: boolean;
};
export type BillingSchedule = BillingScheduleForecast & {
  id: string;
};
export type StudentPaymentSettings = {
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
export type StudentFinanceData = {
  profile: BillingProfile | null;
  schedules: BillingSchedule[];
  charges: StudentCharge[];
  payments: PaymentRecord[];
  paymentSettings: StudentPaymentSettings | null;
};

export async function getStudentFinanceData(studentId: string): Promise<StudentFinanceData> {
  const client = requireSupabase();
  const [profileQuery, schedulesQuery, chargesQuery, paymentSettingsQuery] = await Promise.all([
    client.from("billing_profiles")
      .select("amount,currency,due_day,payment_instructions,active")
      .eq("student_id", studentId)
      .maybeSingle(),
    client.from("billing_schedules")
      .select("id,amount,currency,frequency,custom_interval_days,next_due_date,billing_day")
      .eq("student_id", studentId)
      .eq("active", true)
      .order("next_due_date", { ascending: true }),
    client.from("charges")
      .select("id,amount,currency,due_date,status,created_at")
      .eq("student_id", studentId)
      .order("due_date", { ascending: false }),
    client.from("payment_settings")
      .select("recipient_name,recipient_document,pix_key,pix_key_type,bank_name,bank_code,bank_branch,bank_account,bank_account_digit,bank_account_type,payment_instructions")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (profileQuery.error) throw profileQuery.error;
  if (schedulesQuery.error) throw schedulesQuery.error;
  if (chargesQuery.error) throw chargesQuery.error;
  const settingsCode = (paymentSettingsQuery.error as { code?: string } | null)?.code;
  if (paymentSettingsQuery.error && settingsCode !== "PGRST205" && settingsCode !== "42P01") {
    throw paymentSettingsQuery.error;
  }

  const charges = (chargesQuery.data ?? []) as StudentCharge[];
  const chargeIds = charges.map((charge) => charge.id);
  const paymentsQuery = chargeIds.length
    ? await client.from("payment_records")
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
}
