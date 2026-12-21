import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const scanRoots = [
  "src/platform/mobile/screens",
  "src/platform/mobile/layouts",
  "src/components",
  "src/lib",
];
const featureRoot = "src/features";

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

function collectImports(source) {
  return [...source.matchAll(/(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/g)]
    .map((match) => match[1]);
}

function resolvesInside(specifier, fromFile, directory) {
  if (!specifier.startsWith(".")) return false;
  const target = resolve(dirname(fromFile), specifier).replaceAll("\\", "/");
  const root = resolve(directory).replaceAll("\\", "/");
  return target === root || target.startsWith(root + "/");
}

const errors = [];
const files = scanRoots.flatMap(collectTypeScriptFiles);
const featureFiles = collectTypeScriptFiles(featureRoot);

for (const file of files) {
  if (allowedDirectAccess.has(file)) continue;
  const source = readFileSync(file, "utf8");
  if (/from\s+["'][^"']*\/lib\/supabase(?:\.ts)?["']/.test(source)
    || /\bsupabase\s*\.\s*(?:from|rpc|channel|functions)\s*\(/.test(source)) {
    errors.push(file + ": UI/platform code performs direct Supabase access; move the operation to src/features.");
  }

  const imports = collectImports(source);
  if (file.includes("/components/") && imports.some((specifier) => resolvesInside(specifier, file, "src/platform/mobile/screens"))) {
    errors.push(file + ": shared components cannot depend on platform screens.");
  }

  if (file.startsWith("src/platform/mobile/screens/student/")
    && imports.some((specifier) => specifier.includes("/admin/"))) {
    errors.push(file + ": student screens cannot import admin screens.");
  }
  if (file.startsWith("src/platform/mobile/screens/admin/")
    && imports.some((specifier) => specifier.includes("/student/"))) {
    errors.push(file + ": admin screens cannot import student screens.");
  }
}

for (const file of featureFiles) {
  const source = readFileSync(file, "utf8");
  const imports = collectImports(source);
  if (imports.some((specifier) =>
    resolvesInside(specifier, file, "src/components")
    || resolvesInside(specifier, file, "src/platform")
  )) {
    errors.push(file + ": domain/data features cannot depend on UI components or platform screens.");
  }
}

const appSource = readFileSync("src/App.tsx", "utf8");
if (/from\s+["'][^"']*platform\/mobile\/screens\//.test(appSource)) {
  errors.push("src/App.tsx: mobile screens must be loaded lazily, not through static imports.");
}
const lazyScreenImports = [...appSource.matchAll(/lazy\s*\(\s*\(\s*\)\s*=>\s*import\s*\(\s*["']\.\/platform\/mobile\/screens\//g)];
if (lazyScreenImports.length < 8) {
  errors.push("src/App.tsx: expected lazy imports for the mobile screen modules.");
}

if (errors.length) {
  console.error("Buddy Class architecture boundary validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log(
    "Validated " + files.length + " UI/platform files and " + featureFiles.length
    + " feature files: role boundaries, lazy mobile screens and data/UI dependency direction are intact.",
  );
}
