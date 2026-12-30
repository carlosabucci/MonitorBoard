import { expect, test } from "@playwright/test";

/**
 * Prints do formulário de vaga e do cartão com os campos da #952.
 *
 * Não é teste de produto: é o print que o dono pede para conferir o desenho. O
 * tema vem da preferência que o app lê da API, então o teste intercepta a
 * leitura para fixar claro e escuro — pintar `data-theme` na mão mostraria um
 * tema que o app não teria.
 */
test("prints do formulário e do cartão da vaga", async ({ page }) => {
  const preferencias = (escuro: boolean) =>
    page.route("**/users/me/preferences", (rota) =>
      rota.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ preferences: { dark: escuro } }),
      }),
    );

  const preencher = async () => {
    await page.getByRole("button", { name: "Nova vaga" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel("Título da vaga").fill("Pessoa desenvolvedora (Rust)");
    await page.getByLabel("Departamento").fill("Engenharia");
    await page.getByLabel("Link da vaga").fill("https://linkedin.com/jobs/123");
    await page.getByLabel(/País/).selectOption("BR");
    await page.getByLabel(/Região/).fill("SP");
    await page.getByLabel(/Tipo de contrato/).selectOption("clt");
    await page.getByLabel("Remuneração").fill("5000");
    await page.getByLabel("Até").fill("7000");
    await page.getByLabel(/Período/).selectOption("mes");
  };

  await preferencias(false);
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /contrata/i }).click();

  await preencher();
  expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme") === "dark")).toBe(false);
  await page.getByRole("dialog").screenshot({ path: "/downloads/952-formulario-claro.png" });

  // O cartão da vaga criada, com contrato, faixa e link.
  await page.getByRole("button", { name: "Criar vaga" }).click();
  await expect(page.getByRole("dialog")).toBeHidden({ timeout: 15_000 });
  const cartao = page.locator(".mb-kanban-cartao", { hasText: "Pessoa desenvolvedora (Rust)" }).first();
  await expect(cartao).toBeVisible({ timeout: 15_000 });
  await cartao.screenshot({ path: "/downloads/952-cartao.png" });

  // Escuro: a preferência vem da API, então a rota é trocada e a página recarrega.
  await page.unroute("**/users/me/preferences");
  await preferencias(true);
  await page.goto("/");
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /contrata/i }).click();
  await preencher();
  expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme") === "dark")).toBe(true);
  await page.getByRole("dialog").screenshot({ path: "/downloads/952-formulario-escuro.png" });
});
