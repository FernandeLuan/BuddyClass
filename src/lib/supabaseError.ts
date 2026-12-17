type SupabaseErrorLike = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
  hint?: unknown;
};

function readableErrorField(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value && typeof value === "object") {
    try {
      return JSON.stringify(value) ?? "";
    } catch {
      return "";
    }
  }
  return "";
}

export type ErrorTranslator = (text: string) => string;

export function describeSupabaseError(
  operation: string,
  error: unknown,
  translate: ErrorTranslator = (text) => text,
): string {
  if (!error || typeof error !== "object") {
    return `${operation}: ${translate("erro inesperado ao consultar o Supabase.")}`;
  }

  const value = error as SupabaseErrorLike;
  const code = readableErrorField(value.code);
  const message = readableErrorField(value.message) || translate("O Supabase não informou a mensagem do erro.");
  const details = readableErrorField(value.details);
  const hint = readableErrorField(value.hint);

  return [
    operation,
    code ? `[${code}]` : "",
    message,
    details ? `${translate("Detalhes:")} ${details}` : "",
    hint ? `${translate("Orientação:")} ${hint}` : "",
  ].filter(Boolean).join(" — ");
}
