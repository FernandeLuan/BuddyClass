import assert from "node:assert/strict";
import test from "node:test";
import {
  enrollmentStatusLabel,
  filterStudentDirectory,
  formatAnswerValue,
  formatModuleNumber,
  parseAnswerMap,
  relationOne,
  toggleEvaluationResult,
  answerValuesMatch,
  calculateModuleProgress,
} from "../src/features/shared/domain.ts";

test("relationOne normalizes object, array and empty relations", () => {
  assert.deepEqual(relationOne({ id: "a" }), { id: "a" });
  assert.deepEqual(relationOne([{ id: "a" }, { id: "b" }]), { id: "a" });
  assert.equal(relationOne(null), undefined);
  assert.equal(relationOne([]), undefined);
});

test("parseAnswerMap accepts JSON answer maps and legacy text safely", () => {
  assert.deepEqual(parseAnswerMap('{"q1":"hello","q2":null,"q3":2}'), {
    q1: "hello",
    q2: null,
    q3: 2,
  });
  assert.deepEqual(parseAnswerMap('{"q1":{"Coffee":"Drink","Bread":"Food"}}'), {
    q1: { Coffee: "Drink", Bread: "Food" },
  });
  assert.deepEqual(parseAnswerMap("legacy plain-text response"), {});
  assert.deepEqual(parseAnswerMap("[]"), {});
  assert.deepEqual(parseAnswerMap("{broken"), {});
});

test("formatAnswerValue presents matching answers in a readable format", () => {
  assert.equal(formatAnswerValue("I drink coffee."), "I drink coffee.");
  assert.equal(formatAnswerValue({ Coffee: "Drink", Bread: "Food" }), "Coffee → Drink · Bread → Food");
  assert.equal(formatAnswerValue(null), "");
});

test("formatModuleNumber keeps module positions two digits", () => {
  assert.equal(formatModuleNumber(1), "01");
  assert.equal(formatModuleNumber(12), "12");
  assert.equal(formatModuleNumber(103), "103");
});

test("enrollmentStatusLabel covers known and fallback statuses", () => {
  assert.equal(enrollmentStatusLabel("active"), "Ativo");
  assert.equal(enrollmentStatusLabel("completed"), "Concluído");
  assert.equal(enrollmentStatusLabel("withdrawn"), "Desistente");
  assert.equal(enrollmentStatusLabel("pending"), "Inativo");
});

test("filterStudentDirectory combines case-insensitive search and status", () => {
  const rows = [
    { name: "José Henrique", status: "active" },
    { name: "Maria Silva", status: "inactive" },
    { name: "João Pedro", status: "active" },
  ];
  assert.deepEqual(
    filterStudentDirectory({
      rows,
      search: "  jo ",
      status: "active",
      getName: (row) => row.name,
      getStatus: (row) => row.status,
    }).map((row) => row.name),
    ["José Henrique", "João Pedro"],
  );
  assert.deepEqual(
    filterStudentDirectory({
      rows,
      search: "",
      status: "inactive",
      getName: (row) => row.name,
      getStatus: (row) => row.status,
    }).map((row) => row.name),
    ["Maria Silva"],
  );
});


test("toggleEvaluationResult lets the teacher clear or replace a question mark", () => {
  const initial = { q1: "correct" as const, q2: "needs_revision" as const };
  assert.deepEqual(toggleEvaluationResult(initial, "q1", "correct"), { q2: "needs_revision" });
  assert.deepEqual(toggleEvaluationResult(initial, "q1", "needs_revision"), {
    q1: "needs_revision",
    q2: "needs_revision",
  });
  assert.deepEqual(toggleEvaluationResult({}, "q3", "correct"), { q3: "correct" });
});

test("answerValuesMatch compares answer choices without case or outer-space differences", () => {
  assert.equal(answerValuesMatch("  Iced Tea ", "iced tea"), true);
  assert.equal(answerValuesMatch("Eat", "EAT"), true);
  assert.equal(answerValuesMatch("Ham and cheese", "Iced tea"), false);
  assert.equal(answerValuesMatch("", ""), false);
  assert.equal(answerValuesMatch("Food", null), false);
});


test("calculateModuleProgress clamps completion and handles empty modules", () => {
  assert.deepEqual(calculateModuleProgress(10, 2), { total: 10, completed: 2, percentage: 20 });
  assert.deepEqual(calculateModuleProgress(4, 9), { total: 4, completed: 4, percentage: 100 });
  assert.deepEqual(calculateModuleProgress(0, 2), { total: 0, completed: 0, percentage: 0 });
  assert.deepEqual(calculateModuleProgress(-1, -3), { total: 0, completed: 0, percentage: 0 });
});
