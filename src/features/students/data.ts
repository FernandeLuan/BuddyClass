import { supabase } from "../../lib/supabase";
import type { StudentRow } from "../../app/types";

export type StudentDirectoryData = {
  students: StudentRow[];
  classes: { id: string; name: string }[];
};

export async function getStudentDirectory(): Promise<StudentDirectoryData> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  const [studentQuery, classQuery] = await Promise.all([
    supabase.from("student_profiles")
      .select("profile_id,account_status,entry_date,post_class_material_url,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,email,phone,role)")
      .eq("profile.role", "student").order("entry_date", { ascending: false }),
    supabase.from("classes").select("id,name").order("name"),
  ]);
  if (studentQuery.error) throw studentQuery.error;
  if (classQuery.error) throw classQuery.error;
  return {
    students: (studentQuery.data ?? []) as unknown as StudentRow[],
    classes: (classQuery.data ?? []) as { id: string; name: string }[],
  };
}


export type InviteStudentInput = {
  fullName: string;
  email: string;
  phone: string | null;
  classId: string | null;
  linkExistingAccount?: boolean;
};

export type InviteStudentResult = {
  message?: string;
  warnings?: string[];
  error?: string;
  linked_existing_account?: boolean;
};

export class InviteStudentError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "InviteStudentError";
    this.code = code;
  }
}

export async function inviteStudent(input: InviteStudentInput): Promise<InviteStudentResult> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  const { data, error } = await supabase.functions.invoke("invite-student", {
    body: {
      full_name: input.fullName,
      email: input.email,
      phone: input.phone,
      class_id: input.classId,
      link_existing_account: input.linkExistingAccount === true,
    },
  });
  if (error) {
    let message = error.message;
    let code: string | undefined;
    if (error.context instanceof Response) {
      try {
        const payload = await error.context.json() as { error?: string; code?: string };
        if (payload.error) message = payload.error;
        if (payload.code) code = payload.code;
      } catch {
        // Keep the original Functions error.
      }
    }
    throw new InviteStudentError(message, code);
  }
  if (data?.error) {
    throw new InviteStudentError(
      String(data.error),
      typeof data.code === "string" ? data.code : undefined,
    );
  }
  return (data ?? {}) as InviteStudentResult;
}

export async function updateStudentAccountStatus(
  profileId: string,
  accountStatus: "active" | "inactive",
): Promise<void> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  const { error } = await supabase.from("student_profiles")
    .update({ account_status: accountStatus })
    .eq("profile_id", profileId);
  if (error) throw error;
}

export async function updateStudentDetails(
  profileId: string,
  input: { fullName: string; phone: string | null; postClassMaterialUrl: string | null },
): Promise<void> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  const fullName = input.fullName.trim();
  const phone = input.phone?.trim() || null;
  const postClassMaterialUrl = input.postClassMaterialUrl?.trim() || null;

  if (fullName.length < 2 || fullName.length > 160) {
    throw new Error("O nome completo deve ter entre 2 e 160 caracteres.");
  }
  if (phone && phone.length > 30) {
    throw new Error("O telefone deve ter no máximo 30 caracteres.");
  }
  if (postClassMaterialUrl && (
    postClassMaterialUrl.length > 2048
    || !/^https:\/\/[^\\s]+$/i.test(postClassMaterialUrl)
  )) {
    throw new Error("O link do material deve ser uma URL HTTPS válida.");
  }

  const { error } = await supabase.rpc("admin_update_student_profile", {
    p_profile_id: profileId,
    p_full_name: fullName,
    p_phone: phone,
    p_post_class_material_url: postClassMaterialUrl,
  });
  if (error) throw error;
}
