import assert from "node:assert/strict";
import test from "node:test";
import { normalizeStudentClassName } from "../src/features/students/className.ts";

test("normalizes the common Begginer spelling in student-facing class names", () => {
  assert.equal(normalizeStudentClassName("Begginer A1"), "Beginner A1");
  assert.equal(normalizeStudentClassName("begginer A1"), "beginner A1");
  assert.equal(normalizeStudentClassName("BEGGINER A1"), "BEGINNER A1");
});

test("preserves valid labels and provides a safe fallback", () => {
  assert.equal(normalizeStudentClassName("Beginner A1"), "Beginner A1");
  assert.equal(normalizeStudentClassName("Intermediário B1"), "Intermediário B1");
  assert.equal(normalizeStudentClassName(null), "Sua turma");
  assert.equal(normalizeStudentClassName("  "), "Sua turma");
});
