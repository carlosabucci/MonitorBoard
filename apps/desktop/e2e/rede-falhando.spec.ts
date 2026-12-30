import { expect, test } from "@playwright/test";

/**
 * Rede falhando (#169): a tela tem que dizer o que aconteceu e oferecer
 * "Tentar de novo", nunca ficar em branco.
 *
 * O app carrega normalmente e a falha entra depois, na navegação: as telas
 * buscam os dados ao serem visitadas, então é aí que a falha tem que aparecer.
 * Hoje só Financeiro e Pulse têm estado de erro com botão de repetir — as
 * outras telas são conferidas pelo invariante mais fraco que dá para exigir
 * delas: não ficam em branco e não derrubam o app.
 */
test.describe("rede falhando", () => {
  test("offline no Financeiro mostra o erro e o Tentar de novo recupera", async ({ page }) => {
    await page.route("**/finances/overview*", (rota) => rota.abort("internetdisconnected"));
    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });

    await navegacao.getByRole("button", { name: /^Financeiro/ }).click();

    const erro = page.getByText(/Não foi possível carregar o financeiro agora/);
    await expect(erro).toBeVisible({ timeout: 20_000 });
    const tentarDeNovo = page.getByRole("button", { name: "Tentar de novo" });
    await expect(tentarDeNovo).toBeVisible();

    await page.unroute("**/finances/overview*");
    await tentarDeNovo.click();
    await expect(erro).toBeHidden({ timeout: 20_000 });
  });

  test("500 no Pulse mostra o erro e o Tentar de novo recupera", async ({ page }) => {
    await page.route("**/hr/pulse*", (rota) =>
      rota.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' }),
    );
    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });

    await navegacao.getByRole("button", { name: /^Pulse/ }).click();

    const erro = page.getByText(/Não foi possível carregar o Pulse agora/);
    await expect(erro).toBeVisible({ timeout: 20_000 });

    await page.unroute("**/hr/pulse*");
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(erro).toBeHidden({ timeout: 20_000 });
  });

  test("com a API em 500, as outras telas não ficam em branco", async ({ page }) => {
    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });

    await page.route("**/api/**", (rota) =>
      rota.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' }),
    );

    for (const tela of ["Tarefas", "Projetos", "Calendário", "Relatórios", "OKR", "Gestão"]) {
      await navegacao.getByRole("button", { name: new RegExp(`^${tela}`) }).click();
      const principal = page.locator("main");
      await expect(principal).toBeVisible();
      await expect(principal).not.toBeEmpty();
    }
  });
});
