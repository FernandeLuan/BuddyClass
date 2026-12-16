import currentBuildInfoSource from "../../generated/buildInfo";

export type AppBuildInfo = {
  version: string;
  commitSha: string;
  shortCommit: string;
  commitDate: string;
  commitMessage: string;
  builtAt: string;
};

export const currentBuildInfo: AppBuildInfo = currentBuildInfoSource;

export async function fetchLatestBuildInfo(): Promise<AppBuildInfo | null> {
  try {
    const response = await fetch("/build-info.json?check=" + Date.now(), {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    });
    if (!response.ok) return null;

    const value = await response.json() as Partial<AppBuildInfo>;
    if (
      typeof value.version !== "string"
      || typeof value.commitSha !== "string"
      || typeof value.shortCommit !== "string"
    ) return null;

    return {
      version: value.version,
      commitSha: value.commitSha,
      shortCommit: value.shortCommit,
      commitDate: typeof value.commitDate === "string" ? value.commitDate : "",
      commitMessage: typeof value.commitMessage === "string" ? value.commitMessage : "",
      builtAt: typeof value.builtAt === "string" ? value.builtAt : "",
    };
  } catch {
    return null;
  }
}

export function formatBuildDate(value: string): string {
  if (!value) return "Não disponível";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Não disponível";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}

export function hasNewerBuild(candidate: AppBuildInfo | null): candidate is AppBuildInfo {
  return Boolean(
    candidate?.commitSha
    && candidate.commitSha !== "unknown"
    && currentBuildInfo.commitSha !== "unknown"
    && candidate.commitSha !== currentBuildInfo.commitSha,
  );
}
