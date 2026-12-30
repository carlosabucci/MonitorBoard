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
 * `fixme` porque este caminho **não é testável com a pilha atual**, e um teste
 * que passa sem provar nada é pior que nenhum.
 *
 * Quem responde `/api` no e2e é o *service worker* do msw; `page.route` do
 * Playwright intercepta a rede, e requisição atendida pelo service worker não
 * passa por lá. O 500 nunca acontece: o PATCH é atendido pelo msw e o cartão
 * se move de verdade, então não há falha para o teste observar.
 *
 * Para cobrir de verdade: ou o e2e sobe a API de pé (sem `VITE_MOCKS`), ou o
 * app expõe um jeito de trocar o handler em demonstração. As duas são mudanças
 * de infraestrutura, não de teste — registradas na issue aberta junto deste PR.
 */
test.fixme("quando a gravação falha, o cartão volta e a pessoa é avisada", async ({ page }) => {
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /contrata/i }).click();

  const cartao = page.locator(".mb-kanban-cartao").filter({ hasText: "Backend júnior (Rust)" }).first();
  await expect(cartao).toBeVisible({ timeout: 20_000 });

  const triagem = page.locator("section", { has: page.getByRole("heading", { name: /triagem/i }) }).first();

  // O servidor recusa a gravação.
  await page.route("**/hr/hiring/*", (rota) =>
    rota.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "falhou" }) }),
  );

  await cartao.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");

  // O cartão volta para a coluna de origem e o aviso aparece. A vaga existe
  // duas vezes nos dados de demonstração, então o que prova o retorno é a
  // contagem na coluna de origem, não o texto sumir da tela.
  await expect(page.getByText(/não foi possível mudar a etapa/i)).toBeVisible({ timeout: 20_000 });
  await expect(triagem.getByText("Backend júnior (Rust)")).toHaveCount(1, { timeout: 20_000 });
});
