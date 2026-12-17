import { expect, test } from "@playwright/test";

test.describe("Buddy Class — acesso público mobile", () => {
  test("abre a tela de acesso sem erros fatais de JavaScript", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/", { waitUntil: "domcontentloaded" });

    await expect(page).toHaveTitle(/Buddy Class/i);
    await expect(page.getByRole("heading", { name: "Vamos começar?" })).toBeVisible();
    await expect(page.getByRole("button", { name: /continuar com apple/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /continuar com google/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /entrar com e-mail/i })).toBeVisible();
    await page.getByRole("button", { name: /entrar com e-mail/i }).click();
    await expect(page.getByLabel("E-mail")).toBeVisible();
    await expect(page.getByRole("button", { name: "Enviar link de acesso", exact: true })).toBeVisible();
    await expect(page.locator("#login-password")).toHaveCount(0);
    await page.getByRole("button", { name: "Entrar com senha", exact: true }).click();
    await expect(page.locator("#login-password")).toBeVisible();

    expect(pageErrors, "A página não deve lançar exceções JavaScript").toEqual([]);
  });

  test("mantém o layout dentro da largura de um celular", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Vamos começar?" })).toBeVisible();

    for (const width of [360, 390, 760, 820, 950, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });

      const heroCopy = await page.locator(".auth-login__hero-copy").boundingBox();
      const mascot = await page.locator(".auth-login__mascot").boundingBox();
      expect(heroCopy, `Hero copy ausente em viewport de ${width}px`).not.toBeNull();
      expect(mascot, `Mascote ausente em viewport de ${width}px`).not.toBeNull();
      expect(
        heroCopy!.x + heroCopy!.width,
        `Título e mascote se sobrepõem em viewport de ${width}px`,
      ).toBeLessThanOrEqual(mascot!.x + 1);
    }

    await page.setViewportSize({ width: 390, height: 844 });

    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "",
    }));

    expect(dimensions.viewportMeta).toContain("width=device-width");
    expect(
      dimensions.content,
      `Há rolagem horizontal: conteúdo ${dimensions.content}px, viewport ${dimensions.viewport}px`,
    ).toBeLessThanOrEqual(dimensions.viewport + 1);
  });
});
