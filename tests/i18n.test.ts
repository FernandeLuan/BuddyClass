import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

const languagePath = fileURLToPath(new URL("../src/i18n/LanguageProvider.tsx", import.meta.url));
const screenPath = fileURLToPath(new URL("../src/platform/mobile/screens/student/StudentAreaPage.tsx", import.meta.url));
const languageSource = readFileSync(languagePath, "utf8");
const screenSource = readFileSync(screenPath, "utf8");

function createSourceFile(fileName: string, sourceText: string) {
  return ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function propertyName(name: ts.PropertyName | undefined): string | null {
  if (!name) return null;
  if (ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) return name.text;
  if (ts.isIdentifier(name)) return name.text;
  return null;
}

function collectObjectKeys(object: ts.ObjectLiteralExpression, into: Set<string>) {
  for (const property of object.properties) {
    if (ts.isPropertyAssignment(property)) {
      const key = propertyName(property.name);
      if (key) into.add(key);
    }
  }
}

function collectTranslationKeys(sourceFile: ts.SourceFile) {
  const keys = new Set<string>();

  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node)
      && ts.isIdentifier(node.name)
      && node.name.text === "english"
      && node.initializer
      && ts.isObjectLiteralExpression(node.initializer)) {
      collectObjectKeys(node.initializer, keys);
    }

    if (ts.isCallExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
      && ts.isIdentifier(node.expression.expression)
      && node.expression.expression.text === "Object"
      && node.expression.name.text === "assign"
      && ts.isIdentifier(node.arguments[0])
      && node.arguments[0].text === "english"
      && node.arguments[1]
      && ts.isObjectLiteralExpression(node.arguments[1])) {
      collectObjectKeys(node.arguments[1], keys);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return keys;
}

function collectStringLiterals(node: ts.Node, values: string[] = []) {
  if (ts.isStringLiteralLike(node)) values.push(node.text);
  ts.forEachChild(node, child => collectStringLiterals(child, values));
  return values;
}

function containsTranslationCall(node: ts.Node) {
  let found = false;
  function visit(current: ts.Node) {
    if (ts.isCallExpression(current)
      && ts.isIdentifier(current.expression)
      && current.expression.text === "t") {
      found = true;
    }
    if (!found) ts.forEachChild(current, visit);
  }
  visit(node);
  return found;
}

test("student screen routes all fixed UI copy through complete English translations", () => {
  const languageFile = createSourceFile(languagePath, languageSource);
  const screenFile = createSourceFile(screenPath, screenSource);
  const keys = collectTranslationKeys(languageFile);
  const problems: string[] = [];
  const translatableAttributes = new Set([
    "aria-label",
    "aria-description",
    "placeholder",
    "title",
    "alt",
    "label",
    "eyebrow",
  ]);

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)
      && ts.isIdentifier(node.expression)
      && node.expression.text === "t"
      && node.arguments[0]) {
      for (const key of collectStringLiterals(node.arguments[0])) {
        if (/[\\p{L}\\p{N}]/u.test(key) && !keys.has(key)) {
          const position = screenFile.getLineAndCharacterOfPosition(node.getStart(screenFile));
          problems.push(`Missing English translation for "${key}" at line ${position.line + 1}`);
        }
      }
    }

    if (ts.isJsxText(node)) {
      const text = node.getText(screenFile).trim();
      if (/[\\p{L}\\p{N}]/u.test(text)) {
        const position = screenFile.getLineAndCharacterOfPosition(node.getStart(screenFile));
        problems.push(`Uncatalogued JSX text "${text}" at line ${position.line + 1}`);
      }
    }

    if (ts.isJsxAttribute(node)) {
      const name = propertyName(node.name);
      const initializer = node.initializer;
      if (name && translatableAttributes.has(name) && initializer) {
        const expression = ts.isJsxExpression(initializer) ? initializer.expression : initializer;
        if (expression && !containsTranslationCall(expression)) {
          const rawValues = collectStringLiterals(expression).filter(value => /[\\p{L}\\p{N}]/u.test(value));
          if (rawValues.length) {
            const position = screenFile.getLineAndCharacterOfPosition(node.getStart(screenFile));
            problems.push(`Untranslated ${name} "${rawValues.join(" ")}" at line ${position.line + 1}`);
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(screenFile);
  assert.deepEqual(problems, [], problems.join("\\n"));
});
