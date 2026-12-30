import { expect, test } from "@playwright/test";

/**
 * O cartão que não gravou volta para a coluna de origem (#890).
 *
 * Fica num arquivo próprio, e não junto do resto de Contratação, porque o
 * servidor de demonstração guarda o que foi gravado: um teste anterior que
 * move o mesmo cartão deixa o quadro já mexido e este caminho vira "o cartão
 * não voltou" por um motivo que não é o dele.
 *
 * O que o teste prende: o erro chega rápido (sem as duas repetições de 10 s) e
 * o cartão está de volta na coluna de origem quando o aviso aparece.
 */
test("quando a gravação falha, o cartão volta e a pessoa é avisada", async ({ page }) => {
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /contrata/i }).click();

  const triagem = page.getByRole("region", { name: "Triagem" });
  const cartao = triagem.locator(".mb-kanban-cartao").first();
  await expect(cartao).toBeVisible({ timeout: 20_000 });
  const antes = await triagem.locator(".mb-kanban-cartao").count();

  // Só o PATCH falha: a leitura da lista segue para o servidor de demonstração,
  // senão o quadro viria vazio e o teste acusaria o motivo errado.
  await page.route("**/hr/hiring/*", (rota) =>
    rota.request().method() === "PATCH"
      ? rota.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "falhou" }) })
      : rota.continue(),
  );

  await cartao.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");

  await expect(page.getByText(/não foi possível mudar a etapa/i)).toBeVisible({ timeout: 10_000 });
  // De volta à origem: a contagem é a mesma de antes do movimento.
  await expect(triagem.locator(".mb-kanban-cartao")).toHaveCount(antes, { timeout: 10_000 });
});
