/**
 * Supabase and OAuth providers can return an error_description that is encoded
 * more than once. URLSearchParams decodes one layer; this helper safely removes
 * any remaining percent-encoding before the message is shown to the user.
 */
export function decodeAuthRedirectMessage(value: string): string {
  let decoded = value.replace(/\+/g, " ");

  for (let attempt = 0; attempt < 2 && /%[0-9a-f]{2}/i.test(decoded); attempt += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      break;
    }
  }

  return decoded;
}
