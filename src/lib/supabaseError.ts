type SupabaseErrorLike = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

export function describeSupabaseError(operation: string, error: unknown): string {
  if (!error || typeof error !== "object") {
    return `${operation}: erro inesperado ao consultar o Supabase.`;
  }

  const value = error as SupabaseErrorLike;
  const code = value.code ? `[${value.code}]` : "";
  const message = value.message?.trim() || "O Supabase não informou a mensagem do erro.";
  const details = value.details?.trim();
  const hint = value.hint?.trim();

  return [
    operation,
    code,
    message,
    details ? `Detalhes: ${details}` : "",
    hint ? `Orientação: ${hint}` : "",
  ].filter(Boolean).join(" — ");
}
