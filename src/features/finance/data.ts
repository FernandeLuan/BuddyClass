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
export type FinanceData = {
  charges: Charge[];
  students: FinanceStudent[];
  billingSchedules: { id: string; active: boolean }[];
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
      .select("id,active")
      .eq("active", true),
  ]);
  if (chargesQuery.error) throw chargesQuery.error;
  if (studentsQuery.error) throw studentsQuery.error;
  if (schedulesQuery.error) throw schedulesQuery.error;
  return {
    charges: (chargesQuery.data ?? []) as Charge[],
    students: (studentsQuery.data ?? []) as unknown as FinanceStudent[],
    billingSchedules: (schedulesQuery.data ?? []) as { id: string; active: boolean }[],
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
