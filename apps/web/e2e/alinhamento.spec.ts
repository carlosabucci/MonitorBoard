import { expect, test, type Page } from "@playwright/test";

/**
 * Guarda de alinhamento (#897, #898): a régua do mockup como teste.
 *
 * O que já passou batido uma vez e agora vira teste:
 *
 * - a coluna de ações da tabela cortava o botão ⋯ (largura de 30px para um
 *   botão de 28 mais o respiro) e ainda desenhava reticências ao lado dele;
 * - a faixa do cabeçalho abria com 96px numa tela e 100px nas outras, porque a
 *   fileira de filtros era do tamanho do controle;
 * - o título começava 2px à esquerda nas telas que passavam ícone de 16px;
 * - cada tela escrevia o próprio vão de grade: 12, 13 e 16 na mesma aplicação.
 *
 * As medidas são as do mockup (docs/design/mockups): faixa de 100px, vão de
 * 12px entre cartões e conteúdo começando no mesmo x em toda tela.
 */

const TELAS = [
  "Visão geral",
  "Caixa de entrada",
  "Tarefas",
  "Projetos",
  "Calendário",
  "Equipe",
  "Contratação",
  "Relatórios",
  "Financeiro",
  "OKR",
  "Pulse",
  "Gestão",
  "Notificações",
  "Comunicados",
  "Feedback",
  "Configurações",
];

const VÃO_DO_MOCKUP = 12;
const ALTURA_DA_FAIXA = 100;

async function abrirTela(page: Page, nome: string) {
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  const noTrilho = navegacao.getByRole("button", { name: new RegExp(`^${nome}`) });
  // A Configurações fica no rodapé do trilho, fora do landmark de navegação:
  // quando o botão não está lá, procura na página inteira. Era por isso que a
  // única tela fora da guarda era justamente a que tinha a faixa divergente.
  const botao = (await noTrilho.count()) ? noTrilho : page.getByRole("button", { name: new RegExp(`^${nome}`) });
  await botao.first().click();
  await expect(page.locator(".page.active h1")).toHaveText(nome, { timeout: 20_000 });
  // A tela entra com a animação do kit (180ms): medir antes disso pega o
  // retângulo no meio do caminho.
  await page.waitForTimeout(300);
}

type Medida = {
  tela: string;
  faixa: number;
  tituloX: number;
  conteudoX: number;
  vaos: number[];
  foraDoConteudo: string[];
  celulasCortadas: string[];
  botoesForaDaCelula: string[];
};

/** Mede a tela aberta. Roda dentro do navegador. */
function medir(nome: string): Medida {
  const pagina = document.querySelector(".page.active") as HTMLElement;
  const conteudo = document.querySelector(".content") as HTMLElement;
  const faixa = pagina.querySelector("header") as HTMLElement;
  const titulo = pagina.querySelector("h1") as HTMLElement;
  const conteudoRect = conteudo.getBoundingClientRect();

  const descrever = (el: Element) => {
    const classe = typeof el.className === "string" ? el.className.split(/\s+/).slice(0, 2).join(".") : "";
    return `${el.tagName.toLowerCase()}${classe ? "." + classe : ""} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
  };

  // Vão das grades de cartão. Ficam de fora a grade do calendário (7 colunas
  // sem vão, de propósito) e a da caixa de entrada (duas colunas coladas).
  const ehCartao = (el: Element) => {
    const estilo = getComputedStyle(el);
    return parseFloat(estilo.borderRadius) >= 8 && estilo.backgroundColor !== "rgba(0, 0, 0, 0)";
  };
  const vaos: number[] = [];
  for (const el of pagina.querySelectorAll<HTMLElement>("*")) {
    const estilo = getComputedStyle(el);
    if (estilo.display !== "grid") continue;
    const colunas = estilo.gridTemplateColumns.split(" ").filter(Boolean).length;
    const vao = parseFloat(estilo.gap);
    if (colunas < 2 || colunas > 4 || !Number.isFinite(vao) || vao === 0) continue;
    const filhos = [...el.children];
    // Só a grade cujos filhos são cartões: grade de linha dentro de um cartão
    // (ícone + texto + hora) tem vão próprio e não é régua de tela.
    if (filhos.length < 2 || !filhos.every(ehCartao)) continue;
    vaos.push(vao);
  }

  const foraDoConteudo: string[] = [];
  for (const el of pagina.querySelectorAll<HTMLElement>("*")) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.right > conteudoRect.right + 1.5 || r.left < conteudoRect.left - 1.5) foraDoConteudo.push(descrever(el));
  }

  const celulasCortadas: string[] = [];
  const botoesForaDaCelula: string[] = [];
  for (const celula of pagina.querySelectorAll<HTMLElement>(".mb-table__td")) {
    const r = celula.getBoundingClientRect();
    for (const botao of celula.querySelectorAll("button")) {
      const b = botao.getBoundingClientRect();
      if (b.right > r.right - 1 || b.left < r.left - 1) botoesForaDaCelula.push(descrever(celula));
    }
    // Célula de texto que corta o conteúdo: a tabela usa reticências, então o
    // corte aparece como `scrollWidth` maior que a caixa.
    if ((celula.textContent ?? "").trim().length > 0 && celula.scrollWidth > celula.clientWidth + 2) {
      celulasCortadas.push(descrever(celula));
    }
  }

  return {
    tela: nome,
    faixa: Math.round(faixa?.getBoundingClientRect().height ?? 0),
    tituloX: Math.round(titulo.getBoundingClientRect().x),
    conteudoX: Math.round(conteudoRect.x),
    vaos,
    foraDoConteudo: [...new Set(foraDoConteudo)].slice(0, 5),
    celulasCortadas: [...new Set(celulasCortadas)].slice(0, 5),
    botoesForaDaCelula: [...new Set(botoesForaDaCelula)].slice(0, 5),
  };
}

test("todas as telas seguem a mesma régua de alinhamento", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1094 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible({ timeout: 30_000 });

  const medidas: Medida[] = [];
  for (const tela of TELAS) {
    await abrirTela(page, tela);
    medidas.push(await page.evaluate(medir, tela));
  }

  const problemas: string[] = [];
  const tituloX = medidas[0].tituloX;
  const conteudoX = medidas[0].conteudoX;

  for (const m of medidas) {
    if (m.faixa !== ALTURA_DA_FAIXA) problemas.push(`${m.tela}: faixa de ${m.faixa}px (mockup ${ALTURA_DA_FAIXA})`);
    if (m.tituloX !== tituloX) problemas.push(`${m.tela}: título em x=${m.tituloX} (as outras em ${tituloX})`);
    if (m.conteudoX !== conteudoX) problemas.push(`${m.tela}: conteúdo em x=${m.conteudoX} (as outras em ${conteudoX})`);
    for (const vao of m.vaos) if (vao !== VÃO_DO_MOCKUP) problemas.push(`${m.tela}: grade com vão de ${vao}px (mockup ${VÃO_DO_MOCKUP})`);
    for (const el of m.foraDoConteudo) problemas.push(`${m.tela}: ${el} passa da borda do conteúdo`);
    for (const el of m.celulasCortadas) problemas.push(`${m.tela}: célula cortada ${el}`);
    for (const el of m.botoesForaDaCelula) problemas.push(`${m.tela}: botão fora da célula ${el}`);
  }

  const unicos = [...new Set(problemas)];
  expect(unicos, unicos.join("\n")).toEqual([]);
});

test("em 1280x720 nenhuma célula de tabela é cortada", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible({ timeout: 30_000 });

  const problemas: string[] = [];
  for (const tela of TELAS) {
    await abrirTela(page, tela);
    const achados = await page.evaluate(() => {
      const pagina = document.querySelector(".page.active") as HTMLElement;
      const cortadas: string[] = [];
      const fora: string[] = [];
      for (const celula of pagina.querySelectorAll<HTMLElement>(".mb-table__td")) {
        const r = celula.getBoundingClientRect();
        for (const botao of celula.querySelectorAll("button")) {
          const b = botao.getBoundingClientRect();
          if (b.right > r.right - 1 || b.left < r.left - 1) fora.push((celula.textContent ?? "").trim().slice(0, 24));
        }
        if ((celula.textContent ?? "").trim() && celula.scrollWidth > celula.clientWidth + 2) {
          cortadas.push(`${(celula.textContent ?? "").trim().slice(0, 24)}`);
        }
      }
      return { cortadas: [...new Set(cortadas)], fora: [...new Set(fora)] };
    });
    for (const c of achados.cortadas) problemas.push(`${tela}: célula cortada "${c}"`);
    for (const f of achados.fora) problemas.push(`${tela}: botão fora da célula "${f}"`);
  }
  expect(problemas, problemas.join("\n")).toEqual([]);
});

test("em 1280x720 nenhuma tela estoura na horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible({ timeout: 30_000 });

  const problemas: string[] = [];
  for (const tela of TELAS) {
    await abrirTela(page, tela);
    const estouro = await page.evaluate(() => {
      const pagina = document.querySelector(".page.active") as HTMLElement;
      return { scrollW: pagina.scrollWidth, clientW: pagina.clientWidth };
    });
    if (estouro.scrollW > estouro.clientW + 1) problemas.push(`${tela}: rola ${estouro.scrollW - estouro.clientW}px na horizontal`);
  }
  expect(problemas, problemas.join("\n")).toEqual([]);
});
