import { supabase } from "../../lib/supabase";

export type ChargeStatus = "pending" | "paid" | "canceled";
export type Charge = {
  id: string;
  student_id: string;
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
  paymentSettings: PaymentSettings | null;
  paymentSettingsUnavailable: boolean;
};

export async function getFinanceDashboard(): Promise<FinanceData> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  const [chargesQuery, studentsQuery, paymentSettingsQuery] = await Promise.all([
    supabase.from("charges")
      .select("id,student_id,amount,currency,due_date,status,created_at")
      .order("due_date", { ascending: true }),
    supabase.from("student_profiles")
      .select("profile_id,account_status,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,role)")
      .eq("profile.role", "student").order("entry_date", { ascending: false }),
    supabase.from("payment_settings")
      .select("id,recipient_name,recipient_document,pix_key,pix_key_type,bank_name,bank_code,bank_branch,bank_account,bank_account_digit,bank_account_type,payment_instructions")
      .eq("id", 1).maybeSingle(),
  ]);
  if (chargesQuery.error) throw chargesQuery.error;
  if (studentsQuery.error) throw studentsQuery.error;
  const paymentSettingsCode = (paymentSettingsQuery.error as { code?: string } | null)?.code;
  const paymentSettingsUnavailable = Boolean(
    paymentSettingsQuery.error &&
    paymentSettingsCode !== "PGRST205" &&
    paymentSettingsCode !== "42P01",
  );
  if (paymentSettingsUnavailable) throw paymentSettingsQuery.error;
  return {
    charges: (chargesQuery.data ?? []) as Charge[],
    students: (studentsQuery.data ?? []) as unknown as FinanceStudent[],
    paymentSettings: (paymentSettingsQuery.data ?? null) as PaymentSettings | null,
    paymentSettingsUnavailable: Boolean(paymentSettingsQuery.error),
  };
}
