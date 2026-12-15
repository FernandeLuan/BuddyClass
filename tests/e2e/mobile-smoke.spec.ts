import { expect, test, type Page } from "@playwright/test";

const adminEmail = process.env.E2E_ADMIN_EMAIL || "qa-admin@buddyclass.invalid";
const adminPassword = process.env.E2E_ADMIN_PASSWORD;
const studentEmail = process.env.E2E_STUDENT_EMAIL || "qa-student@buddyclass.invalid";
const studentPassword = process.env.E2E_STUDENT_PASSWORD;

const qaStudentName = "QA Aluno";
const qaClassName = "[QA] Turma E2E - Buddy Class";
const qaCourseName = "[QA] Curso E2E - Buddy Class";
const qaActivityTitle = "[QA] Atividade E2E - Apresentação pessoal";
const qaHiddenActivityTitle = "[QA] Atividade não liberada - Deve ficar oculta";
const qaPrompt = "QA: What is your name and what do you enjoy doing?";
const hiddenAnswerKey = "QA_EXPECTED_ANSWER_MUST_NEVER_BE_VISIBLE_TO_STUDENT";

async function signIn(page: Page, email: string, password: string | undefined) {
  if (!password) throw new Error("Configure E2E_ADMIN_PASSWORD e E2E_STUDENT_PASSWORD nos secrets do GitHub.");
  await page.goto("/");
  await page.getByRole("button", { name: /Entrar com e-mail/ }).click();
  await page.getByLabel("E-mail").fill(email);
  await page.locator("#login-password").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

test.describe("Homologação mobile do Buddy Class", () => {
  test("professor acessa alunos, financeiro, turmas e conteúdo QA", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await signIn(page, adminEmail, adminPassword);
    await expect(page.getByRole("heading", { name: "Olá, QA!" })).toBeVisible();

    await page.getByRole("button", { name: "Alunos", exact: true }).click();
    await expect(page.getByText(studentEmail, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: new RegExp("Abrir detalhes de " + qaStudentName) }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("button", { name: "Inativar acesso" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();

    await page.getByRole("button", { name: "Financeiro", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Cobranças em aberto" })).toBeVisible();
    await expect(page.getByText(qaStudentName, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Abrir cobrança de QA Aluno/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("button", { name: "Recusar" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprovar" })).toBeVisible();
    await page.getByRole("button", { name: "Fechar" }).click();

    await page.getByRole("button", { name: "Mais", exact: true }).click();
    await page.getByRole("button", { name: /Turmas/ }).click();
    await expect(page.getByRole("button", { name: qaClassName, exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Mais", exact: true }).click();
    await page.getByRole("button", { name: /Cursos e módulos/ }).click();
    await expect(page.locator("small").filter({ hasText: qaCourseName })).toBeVisible();

    expect(pageErrors, "Não deve haver exceções JavaScript não tratadas no fluxo do professor").toEqual([]);
  });

  test("aluno vê somente atividades liberadas e nunca recebe o gabarito", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await signIn(page, studentEmail, studentPassword);
    await expect(page.getByRole("heading", { name: "Olá, QA!" })).toBeVisible();

    await page.getByRole("button", { name: "Atividades", exact: true }).click();
    await expect(page.getByRole("heading", { name: qaActivityTitle })).toBeVisible();
    await expect(page.getByText("0 de 2", { exact: true })).toBeVisible();
    await expect(page.getByText("Atividade 2", { exact: true })).toBeVisible();
    await expect(page.getByText("Ainda não liberada", { exact: true })).toBeVisible();
    await expect(page.getByText(qaHiddenActivityTitle, { exact: true })).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: /QA: What is your name and what do you enjoy doing/ })).toBeVisible();
    await expect(page.getByText(hiddenAnswerKey, { exact: true })).toHaveCount(0);

    expect(pageErrors, "Não deve haver exceções JavaScript não tratadas no fluxo do aluno").toEqual([]);
  });
});
