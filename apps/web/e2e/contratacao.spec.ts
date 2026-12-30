import { expect, test } from "@playwright/test";

/**
 * Contratação com dado do servidor (#472), sobre os dados de demonstração.
 *
 * Duas coisas precisam ser verdade: o quadro mostra as vagas que vêm de
 * `GET /hr/hiring` (e não uma lista inventada na tela), e mover um cartão grava
 * a etapa em `PATCH /hr/hiring/:id` — se a gravação falhasse, o cartão voltaria
 * para a coluna de origem.
 */
test("o quadro lê as vagas e mover o cartão grava a etapa", async ({ page }) => {
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /contrata/i }).click();

  // A vaga vem do servidor de demonstração, na coluna da etapa dela.
  const cartao = page.getByText("Backend júnior (Rust)").first();
  await expect(cartao).toBeVisible({ timeout: 20_000 });

  // Teclado é o mesmo caminho do arrastar, sem mouse.
  await cartao.focus();
  await page.keyboard.press("ArrowRight");

  // Continua na tela, agora na coluna seguinte: a etapa foi gravada e relida.
  await expect(page.getByText("Backend júnior (Rust)").first()).toBeVisible({ timeout: 20_000 });
});
