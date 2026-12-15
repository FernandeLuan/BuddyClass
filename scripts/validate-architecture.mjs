import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const scanRoots = [
  "src/platform/mobile/screens",
  "src/platform/mobile/layouts",
  "src/components",
  "src/lib",
];

const allowedDirectAccess = new Set([
  "src/lib/supabase.ts",
  "src/platform/mobile/screens/auth/LoginPage.tsx",
  "src/platform/mobile/screens/auth/PasswordRecoveryPage.tsx",
]);

function collectTypeScriptFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      files.push(...collectTypeScriptFiles(path));
    } else if (/\.(?:ts|tsx)$/.test(entry) && !/\.d\.ts$/.test(entry)) {
      files.push(path.replaceAll("\\", "/"));
    }
  }
  return files;
}

const errors = [];
const files = scanRoots.flatMap(collectTypeScriptFiles);
for (const file of files) {
  if (allowedDirectAccess.has(file)) continue;
  const source = readFileSync(file, "utf8");
  if (/from\s+["'][^"']*\/lib\/supabase(?:\.ts)?["']/.test(source)
    || /\bsupabase\s*\.\s*(?:from|rpc|channel|functions)\s*\(/.test(source)) {
    errors.push(file + ": UI/platform code performs direct Supabase access; move the operation to src/features.");
  }
}

if (errors.length) {
  console.error("Buddy Class architecture boundary validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log("Validated " + files.length + " UI/platform files: Supabase access stays in feature data modules or explicit auth/session boundaries.");
}
