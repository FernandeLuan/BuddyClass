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
  getLatestActivitySubmissions,
  getAvailableActivityIds,
  getCompletedActivityIds,
  getActivitySubmissionWorkflowState,
} from "../src/features/shared/domain.ts";
import { getUpcomingBillingDates, getUnmaterializedBillingForecasts } from "../src/features/finance/billingForecast.ts";
import { decodeAuthRedirectMessage } from "../src/features/auth/redirectError.ts";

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


test("monthly billing forecast keeps the original billing day across short months", () => {
  assert.deepEqual(
    getUpcomingBillingDates({
      amount: 200,
      currency: "BRL",
      frequency: "monthly",
      custom_interval_days: null,
      next_due_date: "2027-01-31",
      billing_day: 31,
    }, 5),
    ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"],
  );
});

test("weekly and biweekly billing forecasts advance by the expected interval", () => {
  const common = {
    amount: 100,
    currency: "BRL",
    custom_interval_days: null,
    next_due_date: "2026-12-16",
    billing_day: 16,
  };
  assert.deepEqual(
    getUpcomingBillingDates({ ...common, frequency: "weekly" }, 3),
    ["2026-12-16", "2026-12-23", "2026-12-30"],
  );
  assert.deepEqual(
    getUpcomingBillingDates({ ...common, frequency: "biweekly" }, 3),
    ["2026-12-16", "2026-12-30", "2027-01-13"],
  );
});

test("custom billing forecast uses the configured interval and returns up to twelve dates", () => {
  const dates = getUpcomingBillingDates({
    amount: 100,
    currency: "BRL",
    frequency: "custom",
    custom_interval_days: 10,
    next_due_date: "2026-12-16",
    billing_day: 16,
  });
  assert.equal(dates.length, 12);
  assert.deepEqual(dates.slice(0, 4), ["2026-12-16", "2026-12-26", "2027-01-05", "2027-01-15"]);
});

test("unmaterialized billing forecasts exclude installments that already have a real charge", () => {
  const schedule = {
    id: "schedule-1",
    amount: 200,
    currency: "BRL",
    frequency: "monthly" as const,
    custom_interval_days: null,
    next_due_date: "2027-01-15",
    billing_day: 15,
  };
  const forecasts = getUnmaterializedBillingForecasts(
    [schedule],
    [
      { schedule_id: "schedule-1", due_date: "2027-01-15" },
      { schedule_id: null, due_date: "2027-02-01" },
    ],
    3,
  );
  assert.deepEqual(forecasts.map((item) => item.due_date), ["2027-02-15", "2027-03-15"]);
  assert.equal(forecasts.reduce((sum, item) => sum + item.amount, 0), 400);
});

test("billing forecast deduplication keeps same-date installments from different schedules", () => {
  const first = {
    id: "schedule-1",
    amount: 200,
    currency: "BRL",
    frequency: "monthly" as const,
    custom_interval_days: null,
    next_due_date: "2027-01-15",
    billing_day: 15,
  };
  const second = { ...first, id: "schedule-2", amount: 150 };
  const forecasts = getUnmaterializedBillingForecasts(
    [first, second],
    [{ schedule_id: "schedule-1", due_date: "2027-01-15" }],
    1,
  );
  assert.deepEqual(forecasts.map((item) => [item.schedule_id, item.due_date]), [
    ["schedule-2", "2027-01-15"],
  ]);
});

test("activity submission queue keeps only the newest attempt per student and activity", () => {
  const oldAttempt = {
    id: "response-old",
    activity_id: "activity-1",
    enrollment_id: "enrollment-1",
    attempt_number: 1,
    submitted_at: "2026-12-10T10:00:00Z",
    evaluation_attempts: [{ evaluator: "teacher", published_at: "2026-12-10T12:00:00Z", result: "needs_revision" }],
  };
  const newestAttempt = {
    ...oldAttempt,
    id: "response-new",
    attempt_number: 2,
    submitted_at: "2026-12-11T10:00:00Z",
    evaluation_attempts: [],
  };
  const otherStudent = {
    ...oldAttempt,
    id: "response-other-student",
    enrollment_id: "enrollment-2",
    submitted_at: "2026-12-09T10:00:00Z",
  };
  assert.deepEqual(
    getLatestActivitySubmissions([oldAttempt, newestAttempt, otherStudent]).map((row) => row.id),
    ["response-new", "response-other-student"],
  );
});

test("activity submission workflow separates pending, sent for revision, and completed", () => {
  const base = {
    activity_id: "activity-1",
    enrollment_id: "enrollment-1",
    attempt_number: 1,
    submitted_at: "2026-12-10T10:00:00Z",
  };
  assert.equal(getActivitySubmissionWorkflowState({ ...base, evaluation_attempts: [] }), "pending");
  assert.equal(getActivitySubmissionWorkflowState({
    ...base,
    evaluation_attempts: [{ evaluator: "teacher", published_at: "2026-12-10T12:00:00Z", result: "needs_revision" }],
  }), "sent");
  // PostgreSQL stores an overall request-for-revision as "review".
  assert.equal(getActivitySubmissionWorkflowState({
    ...base,
    evaluation_attempts: [{ evaluator: "teacher", published_at: "2026-12-10T12:00:00Z", result: "review" }],
  }), "sent");
  assert.equal(getActivitySubmissionWorkflowState({
    ...base,
    evaluation_attempts: [{ evaluator: "teacher", published_at: "2026-12-10T12:00:00Z", result: "correct" }],
  }), "completed");
});


test("available activity count excludes pending and completed submissions but reopens revisions", () => {
  const responses = [
    { id: "pending", activity_id: "activity-pending", enrollment_id: "enrollment-1", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
    { id: "revision", activity_id: "activity-revision", enrollment_id: "enrollment-1", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
    { id: "completed", activity_id: "activity-completed", enrollment_id: "enrollment-1", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
    { id: "revision-old", activity_id: "activity-latest-pending", enrollment_id: "enrollment-1", attempt_number: 1, submitted_at: "2026-12-09T10:00:00Z" },
    { id: "latest-pending", activity_id: "activity-latest-pending", enrollment_id: "enrollment-1", attempt_number: 2, submitted_at: "2026-12-11T10:00:00Z" },
    { id: "other-class", activity_id: "activity-other-class", enrollment_id: "enrollment-2", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
  ];
  const evaluations = [
    { response_id: "revision", result: "needs_revision", published_at: "2026-12-10T12:00:00Z" },
    { response_id: "completed", result: "correct", published_at: "2026-12-10T12:00:00Z" },
    { response_id: "revision-old", result: "needs_revision", published_at: "2026-12-09T12:00:00Z" },
  ];

  assert.deepEqual(
    getAvailableActivityIds(
      ["activity-new", "activity-pending", "activity-revision", "activity-completed", "activity-latest-pending", "activity-other-class"],
      "enrollment-1",
      responses,
      evaluations,
    ),
    ["activity-new", "activity-revision", "activity-other-class"],
  );
});

test("completed activity ids require a correct evaluation for the latest attempt and enrollment", () => {
  const responses = [
    { id: "correct-old", activity_id: "activity-1", enrollment_id: "enrollment-1", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
    { id: "revision-new", activity_id: "activity-1", enrollment_id: "enrollment-1", attempt_number: 2, submitted_at: "2026-12-11T10:00:00Z" },
    { id: "pending", activity_id: "activity-2", enrollment_id: "enrollment-1", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
    { id: "correct", activity_id: "activity-3", enrollment_id: "enrollment-1", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
    { id: "other-enrollment", activity_id: "activity-4", enrollment_id: "enrollment-2", attempt_number: 1, submitted_at: "2026-12-10T10:00:00Z" },
  ];
  const evaluations = [
    { response_id: "correct-old", result: "correct", published_at: "2026-12-10T12:00:00Z" },
    { response_id: "revision-new", result: "needs_revision", published_at: "2026-12-11T12:00:00Z" },
    { response_id: "correct", result: "correct", published_at: "2026-12-10T12:00:00Z" },
    { response_id: "other-enrollment", result: "correct", published_at: "2026-12-10T12:00:00Z" },
  ];

  assert.deepEqual(
    getCompletedActivityIds(
      ["activity-1", "activity-2", "activity-3", "activity-4", "activity-not-submitted"],
      "enrollment-1",
      responses,
      evaluations,
    ),
    ["activity-3"],
  );
});

test("decodeAuthRedirectMessage restores double-encoded Portuguese OAuth errors", () => {
  assert.equal(
    decodeAuthRedirectMessage("Este e-mail ainda n%25C3%25A3o foi autorizado. Pe%25C3%25A7a ao administrador."),
    "Este e-mail ainda não foi autorizado. Peça ao administrador.",
  );
  assert.equal(
    decodeAuthRedirectMessage("Acesso%20negado%3A%20conta%20n%C3%A3o%20cadastrada"),
    "Acesso negado: conta não cadastrada",
  );
  assert.equal(decodeAuthRedirectMessage("Erro comum sem encoding"), "Erro comum sem encoding");
});
