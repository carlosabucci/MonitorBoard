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
 * - "Mover no quadro" também não entra: o quadro da Contratação desenha os
 *   cartões sem `id` e as colunas sem `aoReceber`, então nada é arrastável ali
 *   (o arraste do kit só existe no catálogo, `#/ui`). Testar o movimento seria
 *   testar um recurso que a tela ainda não tem.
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
