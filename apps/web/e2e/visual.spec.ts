import { expect, test, type Page } from "@playwright/test";
import { INSTANTE_DO_SNAPSHOT } from "./instante-do-snapshot";

/**
 * Regressão visual das 16 telas (#165).
 *
 * Cada tela é fotografada em claro e escuro, em duas larguras: 16 × 2 × 2 = 64
 * snapshots. O diff compara pixel a pixel com limiar, e a imagem da diferença
 * fica no artefato quando o teste falha.
 *
 * Três coisas deixam o snapshot determinístico, e as três estão ligadas aqui:
 * animação desligada (`reducedMotion: "reduce"`), fuso fixo (data não muda entre
 * a máquina de quem roda e o CI) e dados de demonstração (`VITE_MOCKS=1`, o
 * mesmo de todo e2e). O baseline só muda por comando explícito:
 *
 *   npx playwright test visual --update-snapshots
 *
 * Nunca no CI: baseline que se atualiza sozinho não guarda regressão nenhuma.
 */

/** Telas do produto, na ordem do menu. Configurações fica no rodapé da lateral. */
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
] as const;

const TEMAS = ["claro", "escuro"] as const;
const LARGURAS = [1280, 1600] as const;

/** Nome de arquivo estável: sem acento, sem espaço, sem caixa alta. */
function arquivo(tela: string, tema: string, largura: number): string {
  const slug = tela
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug}-${tema}-${largura}.png`;
}

async function abrirTela(page: Page, nome: string) {
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await navegacao.getByRole("button", { name: new RegExp(`^${nome}`) }).click();
  await expect(page.locator(".page.active h1")).toHaveText(nome, { timeout: 20_000 });
  // A tela entra com a animação do kit; com `reducedMotion` ela é curta, mas o
  // quadro final ainda precisa assentar antes do clique no obturador.
  await page.waitForTimeout(350);
}

test.describe("regressão visual", () => {
  test.use({ timezoneId: "America/Sao_Paulo", reducedMotion: "reduce" });

  for (const tema of TEMAS) {
    for (const largura of LARGURAS) {
      test(`${tema} a ${largura}px`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: 900 });
        // Tema antes do primeiro render: a preferência mora no armazenamento
        // local e é lida na abertura, então sem isto a foto sairia sempre clara.
        await page.addInitScript((escolhido) => {
          window.localStorage.setItem("inserth:tema", escolhido);
        }, tema);

        // Relógio fixo: o Calendário destaca o dia de hoje e o Painel fala em
        // "hoje", então a foto mudava à meia-noite — e o CI roda em UTC, então
        // ela mudava antes de mudar aqui. O mesmo instante está no servidor de
        // demonstração (`MB_MOCKS_AGORA`), que é quem monta o dado.
        await page.clock.setFixedTime(new Date(INSTANTE_DO_SNAPSHOT));

        await page.goto("/");
        await expect(page.locator(".page.active h1")).toBeVisible({ timeout: 20_000 });
        await page.waitForTimeout(350);

        for (const tela of TELAS) {
          await abrirTela(page, tela);
          await expect(page).toHaveScreenshot(arquivo(tela, tema, largura), {
            animations: "disabled",
            caret: "hide",
            maxDiffPixelRatio: 0.002,
          });
        }

        // A Configurações não está na navegação principal: ela mora no rodapé.
        await page.getByRole("button", { name: "Configurações", exact: true }).click();
        await expect(page.locator(".page.active h1")).toHaveText("Configurações", { timeout: 20_000 });
        await page.waitForTimeout(350);
        await expect(page).toHaveScreenshot(arquivo("Configurações", tema, largura), {
          animations: "disabled",
          caret: "hide",
          maxDiffPixelRatio: 0.002,
        });
      });
    }
  }
});
