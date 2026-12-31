import { expect, test } from "@playwright/test";

/**
 * Login de verdade, ponta a ponta (#163).
 *
 * O caminho é o do usuário: abre o app deslogado, preenche o formulário,
 * entra com a conta do seed, cria uma tarefa para provar que a sessão vale
 * para escrita, e sai. Nada de injetar token no `localStorage` — isso pularia
 * exatamente a parte que costuma quebrar (formulário, `/auth/login`, guarda de
 * sessão e o primeiro `GET` autenticado).
 *
 * Roda sobre a API real e o banco semeado (`playwright.real.config.ts`), em
 * 1280 e 1600 de largura. Seletores por papel e nome acessível, como o resto
 * do e2e do app.
 */

const EMAIL = process.env.E2E_EMAIL ?? "rafael@inserth.com";
const SENHA = process.env.E2E_SENHA ?? "senha-de-demonstracao";

test("entra pelo formulário, cria tarefa e sai", async ({ page }) => {
  await page.goto("/");

  // 1. Chegar ao formulário.
  //
  // O app abre com `authed = true` (`App.tsx`), então numa sessão nova ele
  // mostra o casco antes de qualquer token existir — o formulário só aparece
  // depois de um "Sair". Isso é comportamento do app, não do teste: aqui ele é
  // encontrado do jeito que o usuário encontraria, sem injetar estado.
  // `exact` de propósito: o botão de mostrar a senha tem `aria-label`
  // "Mostrar senha", e um `/senha/i` solto casaria com os dois.
  const campoEmail = page.getByLabel("Email", { exact: true });
  const navConta = page.getByRole("navigation", { name: "Conta" });
  // A tela de entrada é um chunk à parte (#1197): o app abre no splash e só
  // depois resolve para o formulário ou para o casco. Esperar o primeiro dos
  // dois aparecer é o que separa "ainda carregando" de "já entrou".
  await expect(campoEmail.or(navConta)).toBeVisible({ timeout: 30_000 });
  if (!(await campoEmail.isVisible().catch(() => false))) {
    await navConta
      .getByRole("button", { name: /configura/i })
      .click();
    await page.getByRole("button", { name: /sair/i }).first().click();
  }
  await expect(campoEmail).toBeVisible({ timeout: 30_000 });
  await campoEmail.fill(EMAIL);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByRole("button", { name: /entrar/i }).click();

  // 2. A sessão vale: a navegação principal só existe depois do `/auth/me`.
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });

  // 3. Escrita de verdade no banco: uma tarefa nova, achada pela busca.
  await navegacao.getByRole("button", { name: "Tarefas" }).click();
  const titulo = `Tarefa do login real ${Date.now()}`;
  await page.getByRole("button", { name: /nova tarefa/i }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  await dialogo.locator("input").first().fill(titulo);
  await dialogo.getByRole("button", { name: /criar/i }).click();
  await page.getByRole("textbox", { name: /buscar tarefa/i }).fill(titulo);
  await expect(page.getByRole("row", { name: new RegExp(titulo) })).toBeVisible({
    timeout: 20_000,
  });

  // 4. Sair volta ao formulário — e o formulário é o mesmo do começo, não uma
  // tela de erro: é isso que prova que a sessão foi encerrada de verdade.
  await page
    .getByRole("navigation", { name: "Conta" })
    .getByRole("button", { name: /configura/i })
    .click();
  await page.getByRole("button", { name: /sair/i }).first().click();
  await expect(page.locator("#login-email")).toBeVisible({ timeout: 15_000 });
});
