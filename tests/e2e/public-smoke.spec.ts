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

  test("libera o login ao retornar de uma autenticação Google cancelada", async ({ page }) => {
    await page.route("**/auth/v1/authorize**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ url: "#oauth-cancelled" }),
      });
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /continuar com google/i }).click();

    await expect(page).toHaveURL(/#oauth-cancelled$/);
    await expect(page.getByRole("button", { name: /conectando ao google/i })).toBeDisabled();

    // Simula a restauração da página pelo histórico do Safari (back-forward cache).
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));

    await expect(page.getByRole("button", { name: /continuar com google/i })).toBeEnabled();
    await expect(page.getByText(/autenticação foi interrompida/i)).toBeVisible();
  });

  test("libera a biometria ao retornar de uma solicitação interrompida", async ({ page }) => {
    let releaseAuthRequest: (() => void) | undefined;
    const authRequestGate = new Promise<void>((resolve) => {
      releaseAuthRequest = resolve;
    });

    await page.addInitScript(() => {
      if (!("PublicKeyCredential" in window)) {
        Object.defineProperty(window, "PublicKeyCredential", {
          configurable: true,
          value: class PublicKeyCredentialMock {},
        });
      }

      const credentials = navigator.credentials ?? {};
      Object.defineProperty(credentials, "get", {
        configurable: true,
        value: () => new Promise(() => {}),
      });
      if (!navigator.credentials) {
        Object.defineProperty(navigator, "credentials", {
          configurable: true,
          value: credentials,
        });
      }
    });

    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.route("**/auth/v1/**", async (route) => {
        await authRequestGate;
        await route.abort();
      });

      const passkeyButton = page.locator(".auth-provider--passkey");
      await expect(passkeyButton).toBeVisible();
      await passkeyButton.click();
      await expect(passkeyButton).toContainText("Validando biometria...");

      // A restauração precisa liberar a passkey mesmo quando a solicitação original ainda aguarda.
      await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));

      await expect(passkeyButton).toBeEnabled();
      await expect(passkeyButton).not.toContainText("Validando biometria...");
    } finally {
      releaseAuthRequest?.();
    }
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
