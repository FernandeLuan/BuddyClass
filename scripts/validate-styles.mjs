import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const stylesheetPaths = [
  "src/styles/base.css",
  "src/styles/components.css",
  "src/styles/layouts.css",
  "src/styles/responsive.css",
  "src/styles/tokens.css",
  "src/platform/mobile/styles/mobile.css",
];

const requiredSelectors = [
  [ "src/styles/components.css", [
    ".ui-button",
    ".buddy-mascot--small",
    ".buddy-mascot--medium",
    ".buddy-mascot--large",
    ".skeleton-list",
    ".month-calendar",
    ".dashboard-card",
  ] ],
  [ "src/platform/mobile/styles/mobile.css", [
    ".mobile-shell",
    ".dashboard-overview",
    ".student-dashboard-overview",
  ] ],
];

function countCssBraces(source, file) {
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
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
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
        throw new Error(`${file}: closing brace without a matching opening brace.`);
      }
    }
  }

  if (inComment) throw new Error(`${file}: unterminated CSS comment.`);
  if (quote) throw new Error(`${file}: unterminated CSS string.`);
  if (depth !== 0) throw new Error(`${file}: unbalanced CSS braces (${depth} remaining).`);
}

const errors = [];
const styles = new Map();

for (const relativePath of stylesheetPaths) {
  const absolutePath = resolve(process.cwd(), relativePath);
  let source;
  try {
    source = readFileSync(absolutePath, "utf8");
  } catch {
    errors.push(`Missing stylesheet: ${relativePath}`);
    continue;
  }

  styles.set(relativePath, source);
  if (/^\\s*undefined\\s*$/m.test(source)) {
    errors.push(`${relativePath}: contains a literal undefined line; refusing to build broken styles.`);
  }
  try {
    countCssBraces(source, relativePath);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
}

for (const [relativePath, selectors] of requiredSelectors) {
  const source = styles.get(relativePath) ?? "";
  for (const selector of selectors) {
    if (!source.includes(selector)) {
      errors.push(`${relativePath}: required selector ${selector} is missing.`);
    }
  }
}

if (errors.length) {
  console.error("Buddy Class stylesheet validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log(`Validated ${stylesheetPaths.length} Buddy Class stylesheets and required layout selectors.`);
}
