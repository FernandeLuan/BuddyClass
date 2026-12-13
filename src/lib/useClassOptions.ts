import { useCachedQuery } from "./queryCache";
import { supabase } from "./supabase";

export type ClassOption = {
  id: string;
  name: string;
  meet_url: string | null;
  status: string;
};

/** Shared class selector data for admin screens, cached once per account. */
export function useClassOptions() {
  return useCachedQuery<ClassOption[]>(
    "classes:select-options",
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      const { data, error } = await supabase
        .from("classes")
        .select("id,name,meet_url,status")
        .order("name");
      if (error) throw error;
      return (data ?? []) as ClassOption[];
    },
    60_000,
  );
}
