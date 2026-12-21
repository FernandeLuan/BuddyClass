export function normalizeStudentClassName(value: string | null | undefined): string {
  const className = value?.trim();
  if (!className) return "Sua turma";

  return className.replace(/\bbegginer\b/gi, (match) => {
    if (match === match.toUpperCase()) return "BEGINNER";
    if (match[0] === match[0].toUpperCase()) return "Beginner";
    return "beginner";
  });
}
