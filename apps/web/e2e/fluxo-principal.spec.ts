import { expect, test } from "@playwright/test";

/**
 * Fluxo principal no navegador de verdade (#163), sobre os dados de
 * demonstração (`VITE_MOCKS=1`): abrir o app, criar tarefa, andar pelas telas
 * principais e sair.
 *
 * Dois limites, de propósito:
 *
 * - O login não entra: no modo de demonstração o app abre autenticado e o
 *   `/auth/me` sempre responde, então não existe formulário para preencher. O
 *   formulário é coberto pelos testes de `auth-formularios`.
 * - "Mover no quadro" tem teste próprio em `contratacao.spec.ts`: desde o #472 o
 *   quadro lê as vagas do servidor e o cartão grava a etapa ao mover.
 */
test("criar tarefa, andar pelas telas e sair", async ({ page }) => {
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });

  // Criar tarefa.
  await navegacao.getByRole("button", { name: "Tarefas" }).click();
  const titulo = `Tarefa do e2e ${Date.now()}`;
  await page.getByRole("button", { name: /nova tarefa/i }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  await dialogo.locator("input").first().fill(titulo);
  await dialogo.getByRole("button", { name: /criar/i }).click();
  // A tabela pagina de 10 em 10 e ordena por prazo: a tarefa recém-criada não
  // cai necessariamente na primeira página. A busca é o caminho de quem procura
  // o que acabou de criar, e prova as duas coisas de uma vez.
  // O campo é o da tela de Tarefas, não o do casco: é ele que cria a tarefa.
  await page.getByRole("textbox", { name: /buscar tarefa/i }).fill(titulo);
  await expect(page.getByRole("row", { name: new RegExp(titulo) })).toBeVisible({
    timeout: 20_000,
  });

  // As telas principais abrem com conteúdo, sem tela em branco.
  for (const tela of ["Visão geral", "Projetos", "Calendário", "Relatórios", "Financeiro", "OKR"]) {
    await navegacao.getByRole("button", { name: new RegExp(`^${tela}`) }).click();
    await expect(page.locator("main")).not.toBeEmpty();
    await expect(page.locator("main")).toBeVisible();
  }

  // Sair, pela Configurações, volta para o formulário de login.
  await page
    .getByRole("navigation", { name: "Conta" })
    .getByRole("button", { name: /configura/i })
    .click();
  await page.getByRole("button", { name: /sair/i }).first().click();
  await expect(page.locator("#login-email")).toBeVisible({ timeout: 15_000 });
});
