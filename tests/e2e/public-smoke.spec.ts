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

  test("serve os ícones PWA padrão, maskable e Apple com dimensões corretas", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(manifestHref).toContain("manifest.webmanifest?v=14");

    const manifestResponse = await page.request.get("/manifest.webmanifest?v=14");
    expect(manifestResponse.ok()).toBeTruthy();
    const manifest = await manifestResponse.json() as {
      background_color: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };
    expect(manifest.background_color).toBe("#edf7fd");
    expect(manifest.theme_color).toBe("#1678b9");

    const appIconResponse = await page.request.get("/buddy-app-icon.svg?v=11");
    expect(appIconResponse.ok()).toBeTruthy();
    const appIconSvg = await appIconResponse.text();
    expect(appIconSvg).toContain("/images/buddy-mascot-english-v3.webp");
    expect(appIconSvg).toContain("#03cdfc");
    expect(appIconSvg).toContain("#0269ec");
    expect(appIconSvg).toContain('fill="url(#buddy-background)"');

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
      expect(png[25], `O ícone deve usar RGB sem canal alpha: ${url}`).toBe(2);

      let offset = 8;
      let foundEnd = false;
      while (offset + 12 <= png.length) {
        const chunkLength = png.readUInt32BE(offset);
        const chunkType = png.toString("ascii", offset + 4, offset + 8);
        expect(chunkType, `PNG truncado: ${url}`).not.toBe("tRNS");
        offset += chunkLength + 12;
        if (chunkType === "IEND") {
          foundEnd = true;
          break;
        }
      }
      expect(foundEnd, `PNG sem bloco final IEND: ${url}`).toBeTruthy();
    }
  });

  test("mantém a interface clara mesmo quando o iPhone está em modo escuro", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: "Vamos começar?" })).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");

    const pageColor = await page.locator("html").evaluate((element) =>
      getComputedStyle(element).getPropertyValue("--page").trim(),
    );
    expect(pageColor).toBe("#edf7fd");
  });

  test("encerra a sessão local ao confirmar Sair da conta", async ({ page }) => {
    const userId = "00000000-0000-4000-8000-000000000001";
    const supabaseUrl = process.env.VITE_SUPABASE_URL ?? "https://example.supabase.co";
    const supabaseProjectRef = new URL(supabaseUrl).hostname.split(".")[0];
    const supabaseStorageKey = "sb-" + supabaseProjectRef + "-auth-token";
    const session = {
      access_token: "test-access-token",
      token_type: "bearer",
      expires_in: 86400,
      expires_at: Math.floor(Date.now() / 1000) + 86400,
      refresh_token: "test-refresh-token",
      user: {
        id: userId,
        aud: "authenticated",
        role: "authenticated",
        email: "qa-admin@example.com",
        app_metadata: { provider: "email", providers: ["email"] },
        user_metadata: {},
        created_at: "2026-01-01T00:00:00.000Z",
      },
    };

    await page.addInitScript(({ storedSession, storageKey }) => {
      window.localStorage.setItem(storageKey, JSON.stringify(storedSession));
    }, { storedSession: session, storageKey: supabaseStorageKey });

    const corsHeaders = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "apikey, authorization, content-type, x-client-info, prefer",
      "access-control-max-age": "86400",
    };

    await page.route(/\/rest\/v1\/profiles(?:\?.*)?$/, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { ...corsHeaders, "content-type": "application/json" },
        body: JSON.stringify([{
          id: userId,
          full_name: "QA Administrador",
          role: "admin",
          phone: null,
          student_profiles: null,
        }]),
      });
    });

    await page.route(/\/auth\/v1\/logout(?:\?.*)?$/, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      // The app must clear this device's session even when server-side revocation fails.
      await route.fulfill({
        status: 503,
        headers: { ...corsHeaders, "content-type": "application/json" },
        body: JSON.stringify({ message: "Temporary sign-out service failure" }),
      });
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".mobile-shell--admin")).toBeVisible();
    await page.getByRole("button", { name: "Mais", exact: true }).click();
    await expect(page.locator(".more-page")).toBeVisible();

    const signOutButton = page.locator(".more-page__footer .app-settings-signout");
    await expect(signOutButton).toBeVisible();
    await expect(page.locator(".more-page__signout")).toHaveCount(0);
    await expect(page.locator(".more-page__footer")).toBeVisible();
    await expect(signOutButton).toHaveCSS("position", "static");
    await signOutButton.click();
    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole("button", { name: "Sair da conta", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Vamos começar?" })).toBeVisible();
    await expect.poll(() => page.evaluate((storageKey) => localStorage.getItem(storageKey), supabaseStorageKey)).toBeNull();
  });

  test("libera o login ao retornar de uma autenticação Google cancelada", async ({ page }) => {
    await page.route("**/auth/v1/authorize**", async (route) => {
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

  test("aplica a nova hierarquia de azul-marinho, azul e ciano", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    // The application entrypoint imports the shared style bundle asynchronously.
    // Wait until the root design tokens exist before asserting their values.
    await page.waitForFunction(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() !== ""
    );

    const palette = await page.locator("html").evaluate((element) => {
      const styles = getComputedStyle(element);
      return {
        ink: styles.getPropertyValue("--ink").trim(),
        primary: styles.getPropertyValue("--primary").trim(),
        cyan: styles.getPropertyValue("--cyan").trim(),
        cyanStrong: styles.getPropertyValue("--cyan-strong").trim(),
        page: styles.getPropertyValue("--page").trim(),
        surface: styles.getPropertyValue("--surface").trim(),
      };
    });

    expect(palette).toEqual({
      ink: "#0b1f3a",
      primary: "#1678b9",
      cyan: "#22b0d1",
      cyanStrong: "#0b7898",
      page: "#edf7fd",
      surface: "#f2f8fc",
    });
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
