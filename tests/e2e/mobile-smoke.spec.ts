import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const adminEmail = process.env.E2E_ADMIN_EMAIL || "e2e-admin@buddyclass.invalid";
const studentEmail = process.env.E2E_STUDENT_EMAIL || "e2e-student@buddyclass.invalid";
const e2eEnvironment = process.env.E2E_ENVIRONMENT ?? "";
const e2eSupabaseUrl = process.env.E2E_SUPABASE_URL ?? "";
const e2eJwtSecret = process.env.E2E_JWT_SECRET ?? "";
const e2eBaseUrl = process.env.E2E_BASE_URL ?? "";
const productionSupabaseHost = "nbtyuqpuwxlqzjmemgcf.supabase.co";
const productionWorkerHost = "buddyclass.luan-fernande2001.workers.dev";
const isProductionTarget = (() => {
  try {
    return new URL(e2eSupabaseUrl).hostname === productionSupabaseHost
      || (e2eBaseUrl ? new URL(e2eBaseUrl).hostname === productionWorkerHost : false);
  } catch {
    return true;
  }
})();
const canRunAuthenticatedE2E = e2eEnvironment === "isolated"
  && Boolean(e2eSupabaseUrl && e2eJwtSecret)
  && !isProductionTarget;

const e2eStudentName = "E2E Aluno";
const e2eClassName = "[E2E] Turma E2E - Buddy Class";
const e2eCourseName = "[E2E] Curso E2E - Buddy Class";
const e2eActivityTitle = "[E2E] Atividade E2E - Apresentação pessoal";
const e2eActivityId = "e1000000-0000-4000-8000-000000000007";
const e2eHiddenActivityTitle = "[E2E] Atividade não liberada - Deve ficar oculta";
const e2eStudentMaterialUrl = "https://drive.google.com/file/d/e2e-student-material";
const e2eClassMaterialsUrl = "https://drive.google.com/drive/folders/e2e-class-materials";
const e2ePrompt = /What is your name and what do you enjoy doing/;
const hiddenAnswerKey = "E2E_EXPECTED_ANSWER_MUST_NEVER_BE_VISIBLE_TO_STUDENT";

function dateInputValue(date:Date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}

function base64Url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function createIsolatedSession(email: string) {
  if (!e2eJwtSecret) throw new Error("E2E_JWT_SECRET is required for isolated authenticated tests.");

  const isAdmin = email === adminEmail;
  const userId = isAdmin
    ? "e9000000-0000-4000-8000-000000000001"
    : "e9000000-0000-4000-8000-000000000002";
  const fullName = isAdmin ? "E2E Professor" : e2eStudentName;
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 60 * 60;
  const payload = {
    iss: "supabase",
    sub: userId,
    aud: "authenticated",
    exp: expiresAt,
    iat: issuedAt,
    email,
    phone: "",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { full_name: fullName },
    role: "authenticated",
    aal: "aal1",
    amr: [{ method: "password", timestamp: issuedAt }],
    session_id: randomUUID(),
    is_anonymous: false,
  };
  const header = base64Url({ alg: "HS256", typ: "JWT" });
  const claims = base64Url(payload);
  const unsignedToken = header + "." + claims;
  const signature = createHmac("sha256", e2eJwtSecret)
    .update(unsignedToken)
    .digest("base64url");
  const accessToken = unsignedToken + "." + signature;
  const projectRef = new URL(e2eSupabaseUrl).hostname.split(".")[0];

  return {
    storageKey: "sb-" + projectRef + "-auth-token",
    session: {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: expiresAt - issuedAt,
      expires_at: expiresAt,
      refresh_token: "e2e-refresh-" + userId,
      user: {
        id: userId,
        aud: "authenticated",
        role: "authenticated",
        email,
        app_metadata: payload.app_metadata,
        user_metadata: payload.user_metadata,
        created_at: new Date(issuedAt * 1000).toISOString(),
      },
    },
  };
}

async function signIn(page: Page, email: string) {
  const { storageKey, session } = createIsolatedSession(email);
  await page.addInitScript(({ key, storedSession }) => {
    window.localStorage.setItem(key, JSON.stringify(storedSession));
  }, { key: storageKey, storedSession: session });
  await page.goto("/");
}

async function openStudentModule(page: Page) {
  await page.getByRole("button", { name: "Atividades", exact: true }).click();
  const moduleCard = page.locator(".student-module-card").first();
  await expect(moduleCard).toBeVisible();
  await moduleCard.locator(":scope > .student-module-card__summary").click();
  await expect(moduleCard).toHaveAttribute("open", "");
}

test.describe("E2E mobile do Buddy Class", () => {
  test.skip(!canRunAuthenticatedE2E, "Authenticated E2E requires a dedicated isolated Supabase project; production data is never a test fixture.");

  test("cadastro explica conflito de conta Google e permite vinculá-la após confirmação", async ({ page }) => {
    let invitationAttempts = 0;
    await page.route("**/functions/v1/invite-student*", async (route) => {
      if (route.request().method() === "OPTIONS") {
        const origin = route.request().headers().origin ?? "*";
        await route.fulfill({
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
            "Vary": "Origin",
          },
        });
        return;
      }
      invitationAttempts += 1;
      const payload = route.request().postDataJSON() as { link_existing_account?: boolean };
      if (invitationAttempts === 1) {
        expect(payload.link_existing_account).toBe(false);
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            code: "AUTH_USER_EXISTS_NO_PROFILE",
            error: "Este e-mail já possui uma conta confirmada, mas ainda não está vinculado ao Buddy Class. Confirme abaixo para cadastrá-lo como aluno.",
          }),
        });
        return;
      }
      expect(payload.link_existing_account).toBe(true);
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          linked_existing_account: true,
          student_id: "00000000-0000-0000-0000-000000000099",
          message: "Conta existente vinculada como aluno. O acesso ao Buddy Class já está liberado; nenhum novo convite foi enviado.",
          warnings: [],
        }),
      });
    });

    await signIn(page, adminEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();
    await page.getByRole("button", { name: "Alunos", exact: true }).click();
    await page.getByRole("button", { name: "Adicionar aluno" }).click();

    await page.locator("#student-full-name").fill("Conta Google de teste");
    await page.locator("#student-email").fill("google-existing@buddyclass.invalid");
    await page.getByRole("button", { name: "Cadastrar aluno", exact: true }).click();

    const inlineError = page.getByRole("alert");
    await expect(inlineError).toContainText("conta confirmada");
    await expect(page.getByRole("button", { name: "Vincular conta existente como aluno" })).toBeVisible();
    await page.getByRole("button", { name: "Vincular conta existente como aluno" }).click();

    await expect(page.getByRole("heading", { name: "Novo aluno" })).toHaveCount(0);
    await expect(page.locator(".feedback-toast")).toContainText("Conta existente vinculada como aluno");
    expect(invitationAttempts).toBe(2);
  });

  test("título e mascote não se sobrepõem em celular de 360px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");

    const copy = page.locator(".auth-login__hero-copy");
    const mascot = page.locator(".auth-login__mascot");
    await expect(copy).toBeVisible();
    await expect(mascot).toBeVisible();
    await expect(page.locator(".auth-login__panel-inner")).toHaveCSS("justify-content", "center");

    const copyBox = await copy.boundingBox();
    const mascotBox = await mascot.boundingBox();
    expect(copyBox, "O título precisa ocupar uma área mensurável").not.toBeNull();
    expect(mascotBox, "O mascote precisa ocupar uma área mensurável").not.toBeNull();
    expect(copyBox!.x + copyBox!.width + 8).toBeLessThanOrEqual(mascotBox!.x);
  });

  test("professor acessa alunos, financeiro, turmas e conteúdo E2E", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await signIn(page, adminEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();

    const manifestResponse = await page.request.get("/manifest.webmanifest?v=11");
    expect(manifestResponse.ok()).toBeTruthy();
    const manifest = await manifestResponse.json() as {
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };
    expect(manifest.icons.some(icon =>
      icon.src.includes("buddy-icon-192-v11.png") && icon.sizes === "192x192" && icon.purpose === "any"
    )).toBeTruthy();
    expect(manifest.icons.some(icon =>
      icon.src.includes("buddy-icon-512-v11.png") && icon.sizes === "512x512" && icon.purpose === "any"
    )).toBeTruthy();
    expect(manifest.icons.some(icon =>
      icon.src.includes("buddy-icon-maskable-512-v11.png") &&
      icon.sizes === "512x512" &&
      icon.purpose === "maskable"
    )).toBeTruthy();

    const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    expect(appleIcon).toContain("apple-touch-icon-v11.png");

    const iconFiles = [
      ["/buddy-icon-192-v11.png", 192],
      ["/buddy-icon-512-v11.png", 512],
      ["/buddy-icon-maskable-512-v11.png", 512],
      ["/apple-touch-icon-v11.png", 180],
    ] as const;
    for (const [url, expectedSize] of iconFiles) {
      const response = await page.request.get(url);
      expect(response.ok(), `Ícone PWA indisponível: ${url}`).toBeTruthy();
      const png = Buffer.from(await response.body());
      expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(png.readUInt32BE(16)).toBe(expectedSize);
      expect(png.readUInt32BE(20)).toBe(expectedSize);
    }

    await page.getByRole("button", { name: "Alunos", exact: true }).click();
    await expect(page.getByText(studentEmail, { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: new RegExp("Abrir detalhes de " + e2eStudentName) }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText(studentEmail);
    await expect(page.getByRole("button", { name: "Inativar acesso" })).toBeVisible();
    await page.getByRole("button", { name: "Editar cadastro", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Editar cadastro" })).toBeVisible();
    await page.locator("#student-edit-post-class-material").fill(e2eStudentMaterialUrl);
    await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
    await expect(page.locator(".directory-detail a").filter({ hasText: "Abrir material" })).toHaveAttribute("href", e2eStudentMaterialUrl);
    await page.getByRole("button", { name: "Fechar", exact: true }).click();

    await page.getByRole("button", { name: "Financeiro", exact: true }).click();
    await expect(page.locator(".finance-overview .metric-card")).toHaveCount(0);
    await expect(page.getByText("Em atraso", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Cobranças em aberto" })).toBeVisible();
    const studentChargeRow = page.locator(".charge-row--interactive").filter({ hasText: e2eStudentName }).first();
    await expect(studentChargeRow).toBeVisible();
    await studentChargeRow.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("button", { name: "Recusar" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Aprovar" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Editar cobrança" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Marcar como pago" })).toBeVisible();
    await page.getByRole("button", { name: "Fechar" }).click();

    await expect(page.locator(".mobile-shell__header .app-settings-trigger")).toHaveCount(0);
    await page.getByRole("button", { name: "Mais", exact: true }).click();
    const adminSignOut = page.locator(".more-page__footer .app-settings-signout");
    await expect(adminSignOut).toBeVisible();
    const signOutBox = await adminSignOut.boundingBox();
    const bottomNavigationBox = await page.locator(".mobile-bottom-nav").boundingBox();
    expect(signOutBox).not.toBeNull();
    expect(bottomNavigationBox).not.toBeNull();
    expect(signOutBox!.y + signOutBox!.height).toBeLessThanOrEqual(bottomNavigationBox!.y + 1);
    const adminLanguage = page.locator(".more-page__settings .app-settings-card:has(.app-settings-language-options)")
    await expect(adminLanguage).toBeVisible();
    await adminLanguage.locator("summary").click();
    await adminLanguage.getByRole("button", { name: "English", exact: true }).click();
    await expect(page.getByRole("button", { name: "Home", exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await adminLanguage.getByRole("button", { name: "Português (Brasil)", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await adminLanguage.locator("summary").click();

    // The application intentionally uses the light theme only; no appearance card is shown.
    await expect(page.locator(".more-page__settings .app-settings-card")).toHaveCount(5);
    await expect(page.locator(".more-page__settings .app-settings-card").filter({ hasText: "Aparência" })).toHaveCount(0);
    await page.locator(".more-page__item").filter({ hasText: "Turmas" }).locator(":scope > summary").click();
    await expect(page.getByRole("button", { name: e2eClassName, exact: true })).toBeVisible();

    await page.getByRole("button", { name: e2eClassName, exact: true }).click();
    await expect(page.locator(".class-detail-modal")).toBeVisible();
    await page.getByRole("button", { name: "Adicionar horário recorrente" }).click();
    await expect(page.locator(".class-schedule-modal")).toBeVisible();
    const mondayScheduleDay = page.getByRole("checkbox", { name: "Segunda" });
    const thursdayScheduleDay = page.getByRole("checkbox", { name: "Quinta" });
    await page.locator(".class-schedule-day").filter({ has: mondayScheduleDay }).click();
    await page.locator(".class-schedule-day").filter({ has: thursdayScheduleDay }).click();
    await expect(mondayScheduleDay).toBeChecked();
    await expect(thursdayScheduleDay).toBeChecked();
    await page.locator("#class-schedule-time").fill("18:30");

    const scheduleStart = new Date();
    scheduleStart.setDate(scheduleStart.getDate()+1);
    const scheduleEnd = new Date(scheduleStart);
    scheduleEnd.setDate(scheduleEnd.getDate()+13);
    await page.locator("#class-schedule-start").fill(dateInputValue(scheduleStart));
    await page.locator("#class-schedule-end").fill(dateInputValue(scheduleEnd));
    await page.getByRole("button", { name: "Salvar horários", exact: true }).click();
    await expect(page.locator(".class-schedule-row")).toHaveCount(3);
    await expect(page.locator(".class-schedule-row").filter({ hasText: "Segunda" })).toContainText("18:30");
    await expect(page.locator(".class-schedule-row").filter({ hasText: "Quinta" })).toContainText("18:30");

    await page.locator(".class-detail-modal").getByRole("button", { name: "Fechar", exact: true }).click();
    await page.getByRole("button", { name: "Início", exact: true }).click();
    await page.getByRole("button", { name: "Adicionar novo encontro" }).click();
    await expect(page.getByRole("heading", { name: "Novo encontro" })).toBeVisible();
    await expect(page.getByText("Repetir semanalmente", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();

    await page.getByRole("button", { name: "Mais", exact: true }).click();
    await page.locator(".more-page__item").filter({ hasText: "Cursos e módulos" }).locator(":scope > summary").click();
    await expect(page.locator("small").filter({ hasText: e2eCourseName })).toBeVisible();

    const registeredActivities = page.locator(".more-page__item").filter({ hasText: "Atividades cadastradas" });
    await registeredActivities.locator(":scope > summary").click();
    await expect(registeredActivities.locator(".more-page__expanded .activity-subpage")).toBeVisible();
    await expect(registeredActivities).toHaveAttribute("open", "");

    await page.reload();
    await expect(page.locator(".mobile-shell--admin")).toBeVisible();
    await expect(page.locator(".auth-login")).toHaveCount(0);

    expect(pageErrors, "Não deve haver exceções JavaScript não tratadas no fluxo do professor").toEqual([]);
  });

  test("aluno vê unidades compactas, pode expandir e não recebe conteúdo bloqueado", async ({ page }) => {
    const pageErrors: string[] = [];
    const activityItemRequests: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith("/rest/v1/activity_items")) {
        activityItemRequests.push(url.pathname);
      }
    });

    // Fix browser time before mounting the student app so the initial calendar month is deterministic.
    await page.clock.setFixedTime(new Date("2026-12-20T12:00:00-03:00"));
    await signIn(page, studentEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();
    await expect(page.locator(".student-home-streak__flame")).toHaveCSS("top", "-3px");
    const streakTimeline = page.locator(".student-home-streak__timeline");
    await expect(streakTimeline).toBeVisible();
    await expect(streakTimeline.getByText("Últimas aulas", { exact: true })).toHaveCount(0);
    await expect(streakTimeline.getByText("Esta semana", { exact: true })).toHaveCount(0);
    const streakScroller = streakTimeline.locator(".student-home-streak__timeline-items--scrollable");
    await expect(streakScroller).toHaveCount(1);
    const recentAttendanceCount = await streakScroller.locator(".student-home-streak__day.is-attended").count();
    expect(recentAttendanceCount).toBeLessThanOrEqual(2);
    await expect(streakScroller.locator(".student-home-streak__day.is-upcoming").first()).toBeVisible();
    await expect(streakScroller).toHaveCSS("overflow-x", "auto");
    await expect(streakScroller).toHaveCSS("flex-wrap", "nowrap");
    await expect(streakScroller).toHaveAttribute("tabindex", "0");
    const markerOrder = await streakScroller.locator(".student-home-streak__day").evaluateAll(nodes =>
      nodes.map(node => node.classList.contains("is-attended") ? "attended" : "upcoming")
    );
    const firstUpcomingIndex = markerOrder.indexOf("upcoming");
    expect(firstUpcomingIndex).toBeGreaterThanOrEqual(0);
    expect(markerOrder.slice(firstUpcomingIndex).every(marker => marker === "upcoming")).toBeTruthy();
    expect(activityItemRequests, "A Home não deve baixar enunciados de atividades").toHaveLength(0);
    const studentNavigation = page.locator(".mobile-bottom-nav button");
    await expect(studentNavigation).toHaveCount(4);
    await expect(studentNavigation.nth(0)).toContainText("Início");
    await expect(studentNavigation.nth(1)).toContainText("Atividades");
    await expect(studentNavigation.nth(2)).toContainText("Financeiro");
    await expect(studentNavigation.nth(3)).toContainText("Configurações");
    await expect(page.getByRole("button", { name: "Turma", exact: true })).toHaveCount(0);

    const calendarTitle = page.locator(".month-calendar__month-title");
    const previousMonth = page.getByRole("button", { name: "Mês anterior" });
    const nextMonth = page.getByRole("button", { name: "Próximo mês" });
    await expect(calendarTitle).toContainText("Dezembro de 2026");
    await expect(previousMonth).toBeDisabled();
    for (let month = 0; month < 12; month += 1) {
      await nextMonth.click();
    }
    await expect(calendarTitle).toContainText("Dezembro de 2027");
    await expect(nextMonth).toBeDisabled();
    await page.getByRole("button", { name: "Hoje", exact: true }).click();

    await page.getByRole("button", { name: "Atividades", exact: true }).click();
    await expect(page.locator(".mobile-shell__brand-copy small")).toHaveText("Pratique inglês");
    const activityFilters = page.locator(".student-activity-filters");
    await expect(activityFilters).toBeVisible();
    await expect(activityFilters.getByRole("button", { name: "Todos", exact: true })).toHaveAttribute("aria-pressed", "true");
    const courseHeading = page.locator(".student-activity-course-heading");
    await expect(courseHeading.getByRole("heading", { name: "MÓDULOS DO CURSO" })).toBeVisible();
    await expect(courseHeading.locator(".student-activity-course-pill").first()).toBeVisible();
    const firstModuleCard = page.locator(".student-module-card").first();
    await expect(firstModuleCard).toBeVisible();
    await expect(firstModuleCard.locator(".student-module-card__status")).toContainText("Em andamento");
    const moduleMeta = await firstModuleCard.locator(".student-module-card__meta").innerText();
    expect(moduleMeta).not.toContain("•");
    await activityFilters.getByRole("button", { name: "Bloqueados", exact: true }).click();
    await expect(activityFilters.getByRole("button", { name: "Bloqueados", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".student-module-filter-empty")).toBeVisible();
    await activityFilters.getByRole("button", { name: "Todos", exact: true }).click();
    const complementarySection = page.locator(".student-complementary-materials");
    await expect(complementarySection.getByRole("heading", { name: "Materiais das aulas" })).toBeVisible();
    const materialsDisclosure = complementarySection.locator("details.student-lesson-materials");
    await expect(materialsDisclosure).toBeVisible();
    await expect(materialsDisclosure).not.toHaveAttribute("open", "");
    await expect(materialsDisclosure.locator("summary")).toContainText("Pastas da turma");
    await expect(materialsDisclosure.locator(".student-lesson-materials__summary-drive")).toContainText("Drive");
    await expect(materialsDisclosure.locator(".student-lesson-materials__content")).toBeHidden();
    await materialsDisclosure.locator("summary").click();
    await expect(materialsDisclosure.locator(".student-lesson-materials__content")).toBeVisible();
    await expect(materialsDisclosure.getByText("Acesse livros, slides, PDFs, áudios e outros arquivos utilizados nas aulas desta turma.")).toBeVisible();
    const classMaterial = materialsDisclosure.locator(".student-lesson-materials__item--class").first();
    await expect(classMaterial.locator(".student-lesson-materials__copy strong")).toHaveText("Module 1");
    await expect(classMaterial.locator(".student-lesson-materials__copy small")).toContainText("Acesso pelo Google Drive");
    await expect(classMaterial.getByRole("link", { name: /Abrir pasta no Google Drive/ })).toHaveAttribute("href", e2eClassMaterialsUrl);
    const personalMaterial = materialsDisclosure.locator(".student-class-material--individual .student-class-material__link");
    await expect(personalMaterial).toHaveAttribute("href", e2eStudentMaterialUrl);
    await expect(personalMaterial).toContainText("Conteúdo disponibilizado pelo professor apenas para você.");
    const lastModule = page.locator(".student-module-card").last();
    if (await lastModule.count()) {
      const moduleBox = await lastModule.boundingBox();
      const complementaryBox = await complementarySection.boundingBox();
      expect(moduleBox).not.toBeNull();
      expect(complementaryBox).not.toBeNull();
      expect(complementaryBox!.y).toBeGreaterThanOrEqual(moduleBox!.y + moduleBox!.height);
    }
    await page.getByRole("button", { name: "Início", exact: true }).click();

    await page.getByRole("button", { name: "Abrir atividades disponíveis" }).click();
    await expect(page.locator(".student-activity-list")).toBeVisible();
    await expect.poll(() => activityItemRequests.length, { timeout: 12000 }).toBeGreaterThan(0);
    await expect(page.locator(".student-unit-modal")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Unit 1" })).toBeVisible();
    await page.getByRole("button", { name: "Voltar ao módulo" }).click();
    await expect(page.locator(".student-unit-modal")).toHaveCount(0);
    await page.getByRole("button", { name: "Início", exact: true }).click();

    await page.getByRole("button", { name: "Configurações", exact: true }).click();
    const studentSettings = page.locator(".more-page__settings");
    await expect(studentSettings).toBeVisible();
    const settingsCards = studentSettings.locator(".app-settings-card");
    const listSignOut = studentSettings.locator(".app-settings-signout");
    await expect(listSignOut).toBeVisible();
    await expect(listSignOut).toHaveCSS("position", "static");
    await expect(settingsCards).toHaveCount(5);
    await expect(studentSettings.locator(".app-settings-card:not([open])")).toHaveCount(5);
    const studentLanguage = studentSettings.locator(".app-settings-card:has(.app-settings-language-options)");
    await studentLanguage.locator("summary").click();
    await studentLanguage.getByRole("button", { name: "English", exact: true }).click();
    await expect(page.getByRole("button", { name: "Home", exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await studentLanguage.getByRole("button", { name: "Português (Brasil)", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await studentLanguage.locator("summary").click();
    await expect(page.locator(".mobile-shell__header .notification-center")).toBeVisible();

    await page.getByRole("button", { name: "Financeiro", exact: true }).click();
    await expect(page.locator(".finance-overview .overview-stat")).toHaveCount(3);
    await expect(page.getByText("Em atraso", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Registrada em/)).toHaveCount(0);
    await openStudentModule(page);
    await expect(page.getByRole("heading", { name: "Seus módulos" })).toHaveCount(0);
    await expect(page.getByText("0 de 2", { exact: true })).toBeVisible();
    const moduleList = page.locator(".student-activity-list");
    await expect(moduleList).toHaveCSS("row-gap", "10px");
    await expect(moduleList.locator(".student-module-card")).toHaveCSS("margin-top", "0px");

    const releasedUnit = page.locator(".student-module-card button.student-activity-item__summary");
    await expect(releasedUnit).toHaveCount(1);
    await expect(releasedUnit).toContainText("Unit 1");
    await expect(releasedUnit).toContainText(e2eActivityTitle);
    await expect(releasedUnit).toContainText("Nova");
    await expect(page.getByRole("textbox", { name: e2ePrompt })).toHaveCount(0);

    await expect(page.getByText("Unit 2", { exact: true })).toBeVisible();
    await expect(page.getByText("Próxima unidade · liberação após a aula", { exact: true })).toBeVisible();
    await expect(page.locator(".student-activity-preview--locked.student-activity-preview--next")).toHaveCount(1);
    await expect(page.getByText("Bloqueada", { exact: true })).toHaveCount(0);
    await expect(page.getByText(e2eHiddenActivityTitle, { exact: true })).toHaveCount(0);
    await expect(page.getByText(hiddenAnswerKey, { exact: true })).toHaveCount(0);

    await releasedUnit.click();
    const unitSheet = page.locator(".student-unit-modal");
    await expect(unitSheet).toBeVisible();
    await expect(unitSheet.getByRole("heading", { name: "Unit 1" })).toBeVisible();
    await expect(unitSheet.getByText("Unit 2", { exact: true })).toHaveCount(0);
    await expect(page.locator(".student-module-modal")).toHaveCount(0);
    const answerField = page.getByRole("textbox", { name: e2ePrompt });
    await expect(answerField).toBeVisible();
    await expect(page.getByText(hiddenAnswerKey, { exact: true })).toHaveCount(0);

    await answerField.fill("My name is E2E Student and I enjoy learning English.");
    await page.getByRole("button", { name: "Enviar revisão", exact: true }).click();
    await expect(page.getByText("Sua resposta foi enviada. O professor ainda está corrigindo.")).toBeVisible();
    await expect(page.getByText(hiddenAnswerKey, { exact: true })).toHaveCount(0);

    expect(pageErrors, "Não deve haver exceções JavaScript não tratadas no fluxo do aluno").toEqual([]);
  });

  test("professor devolve a atividade para ajustes e aguarda o aluno", async ({ page }) => {
    const pageErrors: string[] = [];
    const responseRowsFromApi: Array<{ activity_id?: string; enrollment_id?: string }> = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("response", async (response) => {
      if (!new URL(response.url()).pathname.endsWith("/rest/v1/student_responses")) return;
      try {
        const payload: unknown = await response.json();
        if (Array.isArray(payload)) {
          responseRowsFromApi.push(...payload.filter((row): row is { activity_id?: string; enrollment_id?: string } =>
            typeof row === "object" && row !== null
          ));
        }
      } catch {
        // Ignore non-JSON or empty REST responses; the UI assertion below reports the result.
      }
    });

    await signIn(page, adminEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();

    await page.getByRole("button", { name: "Mais", exact: true }).click();
    await page.locator(".more-page__item").filter({ hasText: "Respostas dos alunos" }).locator(":scope > summary").click();
    await expect(page.locator(".activity-queue-panel")).toBeVisible();
    await expect.poll(() => responseRowsFromApi.length, { timeout: 12000 }).toBeGreaterThan(0);
    expect(
      responseRowsFromApi.some(row => row.activity_id === e2eActivityId),
      "A consulta REST da fila do professor não retornou a resposta E2E. Payload: " + JSON.stringify(responseRowsFromApi),
    ).toBeTruthy();

    const responseRow = page.locator(".activity-response-row").filter({ hasText: e2eActivityTitle });
    await expect(responseRow).toContainText(e2eStudentName);
    await expect(responseRow).toContainText("Tentativa 1");
    await responseRow.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("My name is E2E Student and I enjoy learning English.", { exact: true })).toBeVisible();

    const questionControls = page.locator(".activity-item-evaluation-controls").first();
    await questionControls.getByRole("button", { name: "Precisa revisar", exact: true }).click();
    await page.getByLabel("Comentário desta questão").fill("Revise a frase e envie uma nova tentativa.");
    await page.locator("#evaluation-feedback").fill("Há um ajuste necessário. Envie a atividade novamente.");
    await page.getByRole("button", { name: "Corrigir atividade", exact: true }).click();

    await page.getByRole("button", { name: /Enviadas/ }).click();
    const sentRow = page.locator(".activity-response-row").filter({ hasText: e2eActivityTitle });
    await expect(sentRow).toContainText(e2eStudentName);
    await expect(sentRow).toContainText("Aguardando aluno");
    expect(pageErrors, "Não deve haver exceções JavaScript não tratadas no fluxo de correção").toEqual([]);
  });

  test("aluno recebe o pedido de revisão e envia uma nova tentativa", async ({ page }) => {
    await signIn(page, studentEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();

    await openStudentModule(page);
    const releasedUnit = page.locator(".student-module-card button.student-activity-item__summary");
    await expect(releasedUnit).toHaveCount(1);
    await expect(releasedUnit).toContainText("Precisa revisar");

    await releasedUnit.click();
    await expect(page.locator(".student-unit-modal")).toBeVisible();
    await expect(page.locator(".student-unit-modal").getByRole("heading", { name: "Unit 1" })).toBeVisible();
    await expect(page.locator(".student-unit-modal").getByText("Há um ajuste necessário. Envie a atividade novamente.")).toBeVisible();
    await expect(page.locator(".student-unit-modal .student-question-feedback__comment")).toHaveText("Revise a frase e envie uma nova tentativa.");
    const answerField = page.getByRole("textbox", { name: e2ePrompt });
    await answerField.fill("My name is E2E Student. I enjoy learning English.");
    await page.getByRole("button", { name: "Enviar revisão", exact: true }).click();
    await expect(page.getByText("Sua resposta foi enviada. O professor ainda está corrigindo.")).toBeVisible();
    await expect(page.getByText(hiddenAnswerKey, { exact: true })).toHaveCount(0);
  });

  test("professor conclui a atividade após o reenvio do aluno", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await signIn(page, adminEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();
    await page.getByRole("button", { name: "Mais", exact: true }).click();
    await page.locator(".more-page__item").filter({ hasText: "Respostas dos alunos" }).locator(":scope > summary").click();

    const responseRow = page.locator(".activity-response-row").filter({ hasText: e2eActivityTitle });
    await expect(responseRow).toContainText("Tentativa 2");
    await responseRow.click();
    await expect(page.getByText("My name is E2E Student. I enjoy learning English.", { exact: true })).toBeVisible();

    const questionControls = page.locator(".activity-item-evaluation-controls").first();
    await questionControls.getByRole("button", { name: "Correto", exact: true }).click();
    await page.getByLabel("Comentário desta questão").fill("Resposta conferida pelo E2E professor.");
    await page.locator("#evaluation-feedback").fill("Devolutiva publicada pelo fluxo automatizado de E2E.");
    await page.getByRole("button", { name: "Corrigir atividade", exact: true }).click();

    await page.getByRole("button", { name: /Concluídas/ }).click();
    const completedRow = page.locator(".activity-response-row").filter({ hasText: e2eActivityTitle });
    await expect(completedRow).toContainText(e2eStudentName);
    await expect(completedRow).toContainText("Concluída");
    expect(pageErrors, "Não deve haver exceções JavaScript não tratadas no fluxo de conclusão").toEqual([]);
  });

  test("login mantém a tela atual durante a validação e abre a Home com skeletons", async ({ page }) => {
    let releaseProfile: (() => void) | undefined;
    let releaseDashboard: (() => void) | undefined;
    let notifyProfileStarted: (() => void) | undefined;
    let notifyDashboardStarted: (() => void) | undefined;

    const profileHold = new Promise<void>(resolve => { releaseProfile = resolve; });
    const dashboardHold = new Promise<void>(resolve => { releaseDashboard = resolve; });
    const profileStarted = new Promise<void>(resolve => { notifyProfileStarted = resolve; });
    const dashboardStarted = new Promise<void>(resolve => { notifyDashboardStarted = resolve; });

    // Use the isolated CI JWT session rather than relying on a password provisioned
    // by the local Auth bootstrap. This keeps this test focused on the UI transition.
    const { session: loginSession } = createIsolatedSession(studentEmail);
    await page.route("**/auth/v1/token?grant_type=password", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(loginSession),
      });
    });
    await page.route("**/rest/v1/profiles**", async route => {
      notifyProfileStarted?.();
      await profileHold;
      await route.continue();
    });
    await page.route("**/rest/v1/rpc/get_student_dashboard_context", async route => {
      notifyDashboardStarted?.();
      await dashboardHold;
      await route.continue();
    });

    await page.goto("/");
    await page.getByRole("button", { name: "Entrar com e-mail", exact: true }).click();
    await page.getByLabel("E-mail").fill(studentEmail);
    await page.getByRole("button", { name: "Entrar com senha", exact: true }).click();
    await page.locator("#login-password").fill("BuddyClass-CI-Student-Only-2026!");
    await page.locator(".auth-login__email-panel form").last()
      .getByRole("button", { name: "Entrar com senha", exact: true }).click();

    await profileStarted;
    await expect(page.locator(".auth-login__profile-loading")).toBeVisible();
    await expect(page.getByText("Finalizando seu acesso", { exact: true })).toHaveCount(0);
    await expect(page.locator(".auth-notice")).toHaveCount(0);

    releaseProfile?.();
    await dashboardStarted;
    await expect(page.locator(".student-home-hero .student-home-skeleton--progress").first()).toBeVisible();
    await expect(page.locator(".student-home-next-card--loading")).toBeVisible();
    await expect(page.locator(".month-calendar__day-skeleton").first()).toBeVisible();
    await expect(page.locator(".auth-login__profile-loading")).toHaveCount(0);

    releaseDashboard?.();
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();
  });

  test("resumo financeiro do aluno mantém os valores em uma linha e cards compactos", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 844 });
    await signIn(page, studentEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();
    await page.getByRole("button", { name: "Financeiro", exact: true }).click();

    await expect(page.locator(".student-finance-charges .page-count")).toHaveCount(0);
    const cards = page.locator(".student-finance-summary-card");
    await expect(cards).toHaveCount(3);
    for (let index = 0; index < 3; index += 1) {
      const metrics = await cards.nth(index).evaluate(element => {
        const amount = element.querySelector(".overview-stat__copy strong");
        const rect = element.getBoundingClientRect();
        return {
          height: rect.height,
          amountFits: amount
            ? amount.scrollWidth <= amount.clientWidth + 1
            : false,
          amountFontSize: amount ? Number.parseFloat(getComputedStyle(amount).fontSize) : Infinity,
        };
      });
      expect(metrics.height).toBeLessThan(85);
      expect(metrics.amountFontSize).toBeLessThanOrEqual(13);
      expect(metrics.amountFits).toBeTruthy();
    }

    const paymentMethods = page.locator(".student-payment-method");
    if (await paymentMethods.count()) {
      await page.locator(".student-payment-details__summary").click();
      const panel = await page.locator(".student-payment-details").boundingBox();
      const body = await page.locator(".student-payment-details__body").boundingBox();
      const method = await paymentMethods.first().boundingBox();
      expect(panel).not.toBeNull();
      expect(body).not.toBeNull();
      expect(method).not.toBeNull();
      expect(method!.width).toBeGreaterThan(panel!.width * 0.9);
      const leftInset = method!.x - body!.x;
      const rightInset = body!.x + body!.width - (method!.x + method!.width);
      expect(Math.abs(leftInset - rightInset)).toBeLessThanOrEqual(2);
    }
  });

  test("configurações do aluno começam diretamente nos cards", async ({ page }) => {
    await signIn(page, studentEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();
    await page.getByRole("button", { name: "Configurações", exact: true }).click();

    await expect(page.locator(".app-settings-card").first()).toBeVisible();
    await expect(page.locator(".app-settings-inline__heading")).toHaveCount(0);
    await expect(page.getByText("PREFERÊNCIAS DA CONTA", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Abra somente a seção que deseja alterar.", { exact: true })).toHaveCount(0);
  });

  test("reload do aluno mostra skeletons locais, sem bootstrap global", async ({ page }) => {
    await signIn(page, studentEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();

    let resumeProfileRequest: (() => void) | undefined;
    const holdProfileRequest = new Promise<void>((resolve) => {
      resumeProfileRequest = resolve;
    });
    let profileRequestStarted: (() => void) | undefined;
    const profileRequestIntercepted = new Promise<void>((resolve) => {
      profileRequestStarted = resolve;
    });
    let resumeDashboardRequest: (() => void) | undefined;
    const holdDashboardRequest = new Promise<void>((resolve) => {
      resumeDashboardRequest = resolve;
    });
    let dashboardRequestStarted: (() => void) | undefined;
    const dashboardRequestIntercepted = new Promise<void>((resolve) => {
      dashboardRequestStarted = resolve;
    });

    await page.route("**/rest/v1/profiles?*", async (route) => {
      profileRequestStarted?.();
      await holdProfileRequest;
      await route.continue();
    });
    await page.route("**/rest/v1/rpc/get_student_dashboard_context", async (route) => {
      dashboardRequestStarted?.();
      await holdDashboardRequest;
      await route.continue();
    });

    await page.evaluate(() => {
      localStorage.setItem("buddy-class:profile-role:e9000000-0000-4000-8000-000000000002", "student");
    });
    await page.reload();
    await profileRequestIntercepted;

    await expect(page.locator(".app-bootstrap")).toHaveCount(0);
    await expect(page.getByText("Preparando seu espaço", { exact: false })).toHaveCount(0);
    await expect(page.locator(".mobile-shell--student")).toBeVisible();
    await expect(page.locator(".student-home-progress .student-home-skeleton--progress").first()).toBeVisible();

    resumeProfileRequest?.();
    await dashboardRequestIntercepted;
    await expect(page.locator(".student-home-next-card--loading")).toBeVisible();
    await expect(page.locator(".month-calendar__day-skeleton").first()).toBeVisible();

    resumeDashboardRequest?.();
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();
  });

  test("aluno visualiza a devolutiva final da atividade concluída", async ({ page }) => {
    await signIn(page, studentEmail);
    await expect(page.getByRole("heading", { name: "Olá, E2E!" })).toBeVisible();

    await openStudentModule(page);
    const releasedUnit = page.locator(".student-module-card button.student-activity-item__summary");
    await expect(releasedUnit).toHaveCount(1);
    await expect(releasedUnit).toContainText("Concluída");

    await releasedUnit.click();
    await expect(page.locator(".student-unit-modal")).toBeVisible();
    await expect(page.getByText("Devolutiva publicada pelo fluxo automatizado de E2E.")).toBeVisible();
    await expect(page.getByText("Resposta conferida pelo E2E professor.")).toBeVisible();
    await expect(page.getByText(hiddenAnswerKey, { exact: true })).toHaveCount(0);
  });
});
