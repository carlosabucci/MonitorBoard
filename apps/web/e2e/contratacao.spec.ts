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

  // A vaga vem do servidor de demonstração, na coluna da etapa dela. O alvo é
  // o cartão (o elemento focável e arrastável), não o texto dentro dele:
  // `focus()` num `<div>` de texto não move o foco, e o teclado nunca chegava
  // ao cartão.
  const cartao = page.locator(".mb-kanban-cartao").filter({ hasText: "Backend júnior (Rust)" }).first();
  await expect(cartao).toBeVisible({ timeout: 20_000 });

  // A coluna de origem é a de triagem: conta antes de mover.
  const triagem = page.locator("section", { has: page.getByRole("heading", { name: /triagem/i }) }).first();
  const antes = await triagem.getByText("Backend júnior (Rust)").count();
  expect(antes).toBe(1);

  // Teclado é o mesmo caminho do arrastar, sem mouse: Espaço pega o cartão,
  // seta move (o padrão de arrastar do WAI-ARIA).
  await cartao.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");

  // O cartão saiu da coluna de origem e continua na tela: a etapa foi gravada
  // e relida do servidor, não só movida no estado local.
  await expect(triagem.getByText("Backend júnior (Rust)")).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByText("Backend júnior (Rust)")).toHaveCount(1);
});

/**
 * O caminho de falha ao mover cartão.
 *
 * A issue #890 nasceu com a pilha antiga: quem respondia `/api` era o *service
 * worker* do msw no navegador, e requisição atendida pelo service worker não
 * passa pelo `page.route` do Playwright — o 500 nunca acontecia e o teste
 * "passava" sem provar nada.
 *
 * Hoje a demonstração é servida pelo **plugin do dev server** (`apiDeDemonstracao`
 * em `vite.config.ts`): a requisição sai do navegador para o servidor do Vite,
 * então o `page.route` intercepta como qualquer outra. O cenário volta a ser
 * testável e deixa de ser `fixme`.
 */
test("quando a gravação falha, o cartão volta e a pessoa é avisada", async ({ page }) => {
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /contrata/i }).click();

  const cartao = page.locator(".mb-kanban-cartao").filter({ hasText: "Backend júnior (Rust)" }).first();
  await expect(cartao).toBeVisible({ timeout: 20_000 });

  // A coluna de origem é lida da tela, não fixada no teste: o mock guarda o
  // estado entre os casos, e o caso anterior pode ter movido esta vaga. O que
  // este teste prova é o invariante — o cartão volta para onde estava.
  const colunaDoCartao = page.locator("section").filter({ hasText: "Backend júnior (Rust)" }).first();
  const origem = await colunaDoCartao.getByRole("heading").first().innerText();
  const colunaDaOrigem = page.locator("section").filter({ has: page.getByRole("heading", { name: origem }) }).first();

  // O servidor recusa a gravação.
  await page.route("**/api/v1/hr/hiring/*", (rota) =>
    rota.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "falhou" }) }),
  );

  await cartao.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");

  // O aviso aparece e o cartão volta para a coluna de onde saiu.
  await expect(page.getByText(/não foi possível mudar a etapa/i)).toBeVisible({ timeout: 20_000 });
  await expect(colunaDaOrigem.getByText("Backend júnior (Rust)")).toHaveCount(1, { timeout: 20_000 });
});
