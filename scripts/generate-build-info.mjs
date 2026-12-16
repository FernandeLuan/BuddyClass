import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const builtAt = new Date().toISOString();

function readGitMetadata() {
  try {
    const output = execFileSync(
      "git",
      ["log", "-1", "--format=%H%n%cI%n%s"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    const [commitSha, commitDate, ...messageParts] = output.split("\n");
    if (commitSha && commitSha.length >= 7) {
      return { commitSha, commitDate, commitMessage: messageParts.join("\n") };
    }
  } catch {
    // Git metadata may not be available in some local preview environments.
  }
  return null;
}

const git = readGitMetadata();
const commitSha = git?.commitSha
  ?? process.env.CF_COMMIT_SHA
  ?? process.env.GITHUB_SHA
  ?? process.env.SOURCE_VERSION
  ?? "unknown";
const commitDate = git?.commitDate
  ?? process.env.CF_COMMIT_TIMESTAMP
  ?? process.env.GITHUB_COMMIT_TIMESTAMP
  ?? builtAt;
const commitMessage = git?.commitMessage
  ?? process.env.CF_COMMIT_MESSAGE
  ?? process.env.GITHUB_COMMIT_MESSAGE
  ?? "Informação do commit indisponível";

const buildInfo = {
  version: packageJson.version,
  commitSha,
  shortCommit: commitSha === "unknown" ? "unknown" : commitSha.slice(0, 7),
  commitDate,
  commitMessage,
  builtAt,
};

const serialized = JSON.stringify(buildInfo, null, 2);
const generatedDirectory = new URL("../src/generated/", import.meta.url);
await mkdir(generatedDirectory, { recursive: true });
await writeFile(new URL("../src/generated/buildInfo.ts", import.meta.url),
  "const buildInfo = " + serialized + " as const;\n\nexport default buildInfo;\n");
await writeFile(new URL("../public/build-info.json", import.meta.url), serialized + "\n");

process.stdout.write(
  "Build metadata generated: v" + buildInfo.version + " · " + buildInfo.shortCommit + "\n",
);
