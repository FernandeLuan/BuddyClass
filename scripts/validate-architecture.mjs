import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const sourceRoots = [
  "src/app",
  "src/components",
  "src/features",
  "src/lib",
  "src/platform/mobile",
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
const warnings = [];
const files = sourceRoots.flatMap(collectTypeScriptFiles);

for (const file of files) {
  const source = readFileSync(file, "utf8");
  const normalizedFile = file.replaceAll("\\", "/");
  const lineCount = source.split("\n").length;

  if (normalizedFile.startsWith("src/platform/mobile/screens/")
    && lineCount > 950) {
    warnings.push(normalizedFile + ": " + lineCount + " lines; consider extracting a focused component or hook.");
  }

  if (normalizedFile.startsWith("src/platform/mobile/screens/admin/")
    && /from\s+["'][^"']*platform\/mobile\/screens\/student\//.test(source)) {
    errors.push(normalizedFile + ": admin screens must not depend on student screens.");
  }
  if (normalizedFile.startsWith("src/platform/mobile/screens/student/")
    && /from\s+["'][^"']*platform\/mobile\/screens\/admin\//.test(source)) {
    errors.push(normalizedFile + ": student screens must not depend on admin screens.");
  }

  if (normalizedFile.startsWith("src/components/")
    && /from\s+["'][^"']*platform\/mobile\/(?:screens|layouts)\//.test(source)) {
    errors.push(normalizedFile + ": shared components must not depend on platform-specific screens or layouts.");
  }

  if (normalizedFile.startsWith("src/features/")) {
    if (/from\s+["'][^"']*platform\/mobile\//.test(source)) {
      errors.push(normalizedFile + ": feature modules must not depend on UI platform modules.");
    }
    if (/from\s+["'](?:react|react-dom)(?:\/|["'])/.test(source)) {
      errors.push(normalizedFile + ": feature data/domain modules must remain framework-independent.");
    }
  }

  if (normalizedFile.startsWith("src/platform/mobile/") && /from\s+["'][^"']*platform\/web\//.test(source)) {
    errors.push(normalizedFile + ": the mobile platform must not import web-platform code.");
  }

  const isUiLayer = normalizedFile.startsWith("src/components/")
    || normalizedFile.startsWith("src/platform/mobile/");
  if (isUiLayer && !allowedDirectAccess.has(normalizedFile)
    && (/from\s+["'][^"']*\/lib\/supabase(?:\.ts)?["']/.test(source)
      || /\bsupabase\s*\.\s*(?:from|rpc|channel|functions)\s*\(/.test(source))) {
    errors.push(normalizedFile + ": UI/platform code performs direct Supabase access; move the operation to src/features or an explicit auth boundary.");
  }
}

const webRoot = resolve(process.cwd(), "src/platform/web");
try {
  const webFiles = collectTypeScriptFiles(webRoot);
  if (webFiles.length) {
    errors.push("src/platform/web contains active TypeScript UI files; this product is currently mobile-only.");
  }
} catch {
  // The web planning folder is optional and may not exist.
}

if (errors.length) {
  console.error("Buddy Class architecture boundary validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log("Validated " + files.length + " source files: mobile-only platform, isolated student/admin screens, framework-independent feature modules and centralized Supabase access.");
}

if (warnings.length) {
  console.warn("Buddy Class maintainability warnings:");
  for (const warning of warnings) console.warn(" - " + warning);
}
