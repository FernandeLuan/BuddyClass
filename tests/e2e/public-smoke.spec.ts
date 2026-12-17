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
    await page.route("https://example.supabase.co/auth/v1/authorize**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><head><title>Google simulado</title></head><body>Autenticação cancelada</body></html>",
      });
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /continuar com google/i }).click();

    await expect(page).toHaveTitle("Google simulado");

    // Volta pelo histórico do navegador, como quando o usuário cancela o provedor.
    await page.goBack({ waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: "Vamos começar?" })).toBeVisible();
    await expect(page.getByRole("button", { name: /continuar com google/i })).toBeEnabled();
    await expect(page.getByRole("button", { name: /conectando ao google/i })).toHaveCount(0);
  });

  test("cancela a biometria ao sair da página e libera o botão no retorno", async ({ page }) => {
    await page.addInitScript(() => {
      if (!("PublicKeyCredential" in window)) {
        Object.defineProperty(window, "PublicKeyCredential", {
          configurable: true,
          value: class PublicKeyCredentialMock {},
        });
      }

      const credentials = navigator.credentials ?? {};
      // Supabase checks for both WebAuthn methods before starting a passkey ceremony.
      // Playwright WebKit may not expose either method, so provide the minimal API surface.
      Object.defineProperty(credentials, "create", {
        configurable: true,
        value: () => Promise.reject(new DOMException("Not used by passkey sign-in.", "NotSupportedError")),
      });
      Object.defineProperty(credentials, "get", {
        configurable: true,
        value: (options: { signal?: AbortSignal }) => new Promise<Credential | null>((_resolve, reject) => {
          const abort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
          if (options?.signal?.aborted) abort();
          else options?.signal?.addEventListener("abort", abort, { once: true });
        }),
      });
      if (!navigator.credentials) {
        Object.defineProperty(navigator, "credentials", {
          configurable: true,
          value: credentials,
        });
      }
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    const relyingPartyId = new URL(page.url()).hostname;
    await page.route("**/auth/v1/passkeys/authentication/options**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          challenge_id: "11111111-1111-4111-8111-111111111111",
          expires_at: Math.floor(Date.now() / 1000) + 60,
          options: {
            challenge: "ZmFrZS1jaGFsbGVuZ2U",
            timeout: 60000,
            rpId: relyingPartyId,
            allowCredentials: [],
            userVerification: "preferred",
          },
        }),
      });
    });

    const passkeyButton = page.locator(".auth-provider--passkey");
    await expect(passkeyButton).toBeVisible();
    await passkeyButton.click();
    await expect(passkeyButton).toContainText("Validando biometria...");

    // A saída real da página aborta a cerimônia; o simples retorno de foco não a cancela.
    await page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      window.dispatchEvent(new Event("pageshow"));
    });

    await expect(passkeyButton).toBeEnabled();
    await expect(passkeyButton).not.toContainText("Validando biometria...");
    await expect(page.getByText(/solicitação de biometria foi cancelada/i)).toBeVisible();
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
