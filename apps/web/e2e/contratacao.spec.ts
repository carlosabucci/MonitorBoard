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
 * O caminho de falha ao mover o cartão (#890).
 *
 * A dúvida era se `page.route` alcançava a requisição: quem responde `/api` no
 * e2e é o plugin do Vite (`apiDeDemonstracao`), que roda no servidor de
 * desenvolvimento, e **não** o service worker do msw — o app não chama
 * `worker.start()` nesse modo. Como a requisição sai do navegador, o
 * `page.route` do Playwright a intercepta antes de ela chegar ao plugin, e o
 * 500 armado aqui acontece de verdade.
 */
test("quando a gravação falha, o cartão volta e a pessoa é avisada", async ({ page }) => {
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /contrata/i }).click();

  const cartao = page.locator(".mb-kanban-cartao").filter({ hasText: "Backend júnior (Rust)" }).first();
  await expect(cartao).toBeVisible({ timeout: 20_000 });

  const triagem = page.locator("section", { has: page.getByRole("heading", { name: /triagem/i }) }).first();

  // O servidor recusa a gravação — e só a gravação. O padrão pega toda rota
  // sob `/hr/hiring/`, então a leitura da lista também cairia no 500, o quadro
  // viria vazio e o teste acusaria "o cartão não voltou" por um motivo que não
  // é o dele. Só o PATCH falha; o GET segue para o plugin de demonstração.
  await page.route("**/hr/hiring/*", (rota) =>
    rota.request().method() === "PATCH"
      ? rota.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "falhou" }) })
      : rota.continue(),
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
