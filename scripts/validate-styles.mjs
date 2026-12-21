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
  ]],
];

const errors = new Set();
const visited = new Set();
const sources = new Map();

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
  sources.set(relativePath, source);
  if (/^\s*undefined\s*$/m.test(source)) {
    errors.add(relativePath + ": contains a literal undefined line.");
  }
  validateCss(source, relativePath);

  const imports = source.matchAll(/@import\s+(?:url\()?[\"']([^\"']+)[\"']\)?\s*;/g);
  for (const match of imports) {
    const imported = match[1];
    if (/^(?:https?:|data:|\/\/)/i.test(imported)) continue;
    const importedPath = resolve(dirname(absolutePath), imported);
    const projectRelative = importedPath.slice(process.cwd().length + 1);
    visitStylesheet(projectRelative);
  }
}

function collectRules(source, file) {
  const rules = [];

  function findClosingBrace(open, limit) {
    let depth = 1;
    let quote = null;
    let escaped = false;
    let inComment = false;

    for (let index = open + 1; index < limit; index += 1) {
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
      if (char === "}" && --depth === 0) return index;
    }
    return -1;
  }

  function scan(start, limit, context) {
    let index = start;
    let segmentStart = start;
    let quote = null;
    let escaped = false;
    let inComment = false;

    while (index < limit) {
      const char = source[index];
      const next = source[index + 1];

      if (inComment) {
        if (char === "*" && next === "/") {
          inComment = false;
          index += 2;
          continue;
        }
        index += 1;
        continue;
      }
      if (quote) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) quote = null;
        index += 1;
        continue;
      }
      if (char === "/" && next === "*") {
        inComment = true;
        index += 2;
        continue;
      }
      if (char === "'" || char === '"') {
        quote = char;
        index += 1;
        continue;
      }

      if (char === "{") {
        const prelude = source.slice(segmentStart, index).trim();
        const close = findClosingBrace(index, limit);
        if (close < 0) {
          errors.add(file + ": unable to parse a CSS rule block.");
          return;
        }

        if (/^@(media|supports|container|layer|document)\b/.test(prelude)) {
          scan(index + 1, close, context + " " + prelude.replace(/\s+/g, " "));
        } else if (prelude && !prelude.startsWith("@")) {
          const selector = prelude
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/\s+/g, " ")
            .trim();
          const declarations = source.slice(index + 1, close)
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .trim()
            .replace(/\s+/g, " ");
          rules.push({
            file,
            selector,
            context: context.trim(),
            declarations,
          });
        }

        index = close + 1;
        segmentStart = index;
        continue;
      }
      if (char === "}") segmentStart = index + 1;
      index += 1;
    }
  }

  scan(0, source.length, "");
  return rules;
}

for (const entrypoint of entrypoints) visitStylesheet(entrypoint);

for (const [relativePath, selectors] of requiredSelectors) {
  const source = sources.get(relativePath);
  if (!source) continue;
  for (const selector of selectors) {
    if (!source.includes(selector)) errors.add(relativePath + ": required selector " + selector + " is missing.");
  }
}

// Reject byte-for-byte-equivalent selector rules in the same cascade context.
// Rules with different declarations or different media contexts remain valid overrides.
const seenRules = new Map();
for (const [file, source] of sources) {
  for (const rule of collectRules(source, file)) {
    const key = [rule.context, rule.selector, rule.declarations].join("\u0000");
    const previous = seenRules.get(key);
    if (previous) {
      errors.add(
        "Duplicate identical CSS rule " + rule.selector
        + " in " + previous + " and " + file
        + " (same media context and declarations).",
      );
    } else {
      seenRules.set(key, file);
    }
  }
}

if (errors.size) {
  console.error("Buddy Class stylesheet validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log("Validated " + visited.size + " mobile/global stylesheets, local @imports, CSS syntax, critical selectors and duplicate-rule elimination.");
}
