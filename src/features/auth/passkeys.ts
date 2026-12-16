import { supabase } from "../../lib/supabase";

export type PasskeyRecord = {
  id: string;
  friendly_name: string | null;
  created_at: string;
  last_used_at?: string | null;
};

function requireSupabase() {
  if (!supabase) throw new Error("O serviço de autenticação não está configurado.");
  return supabase;
}

export async function listCurrentPasskeys(): Promise<PasskeyRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client.auth.passkey.list();
  if (error) throw error;
  return (data ?? []) as PasskeyRecord[];
}

export async function registerCurrentPasskey(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.registerPasskey();
  if (error) throw error;
}

export async function deleteCurrentPasskey(passkeyId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.passkey.delete({ passkeyId });
  if (error) throw error;
}
