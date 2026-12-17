import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const entrypoints = [
  "src/styles/index.css",
  "src/platform/mobile/styles/index.css",
];

const requiredSelectors = [
  ["src/platform/mobile/styles/components.css", [
    ".ui-button",
    ".month-calendar",
    ".dashboard-card",
    ".finance-section__heading",
    ".directory-list-heading",
  ]],
  ["src/platform/mobile/styles/mobile.css", [
    ".mobile-shell",
    ".student-dashboard-overview",
    ':root[data-theme="dark"] body :is(',
    "background-image:none !important;",
  ]],
];

const errors = new Set();
const visited = new Set();

function validateCss(source, file) {
  let depth = 0;
  let quote = null;
  let inComment = false;
  let escaped = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];

    if (inComment) {
      if (char === "*" && next === "/") {
        inComment = false;
        index += 1;
      }
      continue;
    }

    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      continue;
    }

    if (char === "/" && next === "*") {
      inComment = true;
      index += 1;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth < 0) {
        errors.add(file + ": closing brace without a matching opening brace.");
        return;
      }
    }
  }

  if (inComment) errors.add(file + ": unterminated CSS comment.");
  if (quote) errors.add(file + ": unterminated CSS string.");
  if (depth !== 0) errors.add(file + ": unbalanced CSS braces (" + depth + " remaining).");
}

function visitStylesheet(relativePath) {
  const absolutePath = resolve(process.cwd(), relativePath);
  if (visited.has(absolutePath)) return;
  visited.add(absolutePath);

  if (!existsSync(absolutePath)) {
    errors.add("Missing stylesheet: " + relativePath);
    return;
  }

  const source = readFileSync(absolutePath, "utf8");
  if (/^\s*undefined\s*$/m.test(source)) {
    errors.add(relativePath + ": contains a literal undefined line.");
  }
  validateCss(source, relativePath);

  const imports = source.matchAll(/@import\s+(?:url\()?["']([^"']+)["']\)?\s*;/g);
  for (const match of imports) {
    const imported = match[1];
    if (/^(?:https?:|data:|\/\/)/i.test(imported)) continue;
    const importedPath = resolve(dirname(absolutePath), imported);
    const projectRelative = importedPath.slice(process.cwd().length + 1);
    visitStylesheet(projectRelative);
  }
}

for (const entrypoint of entrypoints) visitStylesheet(entrypoint);

for (const [relativePath, selectors] of requiredSelectors) {
  const absolutePath = resolve(process.cwd(), relativePath);
  if (!existsSync(absolutePath)) continue;
  const source = readFileSync(absolutePath, "utf8");
  for (const selector of selectors) {
    if (!source.includes(selector)) errors.add(relativePath + ": required selector " + selector + " is missing.");
  }
}

if (errors.size) {
  console.error("Buddy Class stylesheet validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log("Validated " + visited.size + " mobile/global stylesheets, local @imports, CSS braces and critical selectors.");
}
