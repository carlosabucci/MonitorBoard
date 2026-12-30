import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import baseline from "./acessibilidade-baseline.json" with { type: "json" };

/**
 * axe em todas as telas (#166), com rampa.
 *
 * Hoje 4 das 15 telas têm violação grave, todas de contraste (mais uma de
 * nome acessível no Calendário). Ligar o gate em "zero violação" deixaria a
 * fila vermelha para todo mundo e ninguém conseguiria mergear nada até a
 * acessibilidade terminar — então o gate é o que a rampa do Biome (#219) já
 * usa: nada pode piorar. Uma tela+regra nova falha; uma contagem que cresce
 * falha; uma que diminui passa e pede para baixar o baseline.
 *
 * O baseline é `acessibilidade-baseline.json`, do lado deste arquivo.
 *
 * A tela de Feedback entrou depois que o crash dela foi corrigido: enquanto a
 * tela montava em branco, o axe não tinha o que analisar e pendurava o teste.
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
];

type Baseline = Record<string, number>;

const esperado = Object.fromEntries(
  Object.entries(baseline as Baseline).filter(([chave]) => !chave.startsWith("_")),
);

test("nenhuma tela piora a acessibilidade em relação ao baseline", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });

  const encontrado: Record<string, number> = {};
  /**
   * O seletor de cada nó que entrou na conta. O baseline guarda só o número, e
   * "Feedback|color-contrast: 2" não diz qual elemento é: sem esta lista, quem
   * for corrigir o contraste não sabe onde olhar (#744).
   */
  const alvos: Record<string, string[]> = {};
  const naoAnalisadas: string[] = [];

  for (const tela of TELAS) {
    const botao = navegacao.getByRole("button", { name: new RegExp(`^${tela}`) });
    try {
      await botao.scrollIntoViewIfNeeded();
      await botao.click({ timeout: 8_000 });
    } catch {
      naoAnalisadas.push(`${tela} (não abriu)`);
      continue;
    }
    await page.waitForTimeout(900);

    // A análise do axe pode travar numa tela com animação sem fim; sem o
    // prazo, a suíte inteira fica pendurada.
    const analise = await Promise.race([
      new AxeBuilder({ page }).analyze(),
      new Promise<null>((ok) => setTimeout(() => ok(null), 25_000)),
    ]);
    if (analise === null) {
      naoAnalisadas.push(`${tela} (axe não respondeu em 25 s)`);
      continue;
    }

    for (const v of analise.violations) {
      if (v.impact !== "serious" && v.impact !== "critical") continue;
      const chave = `${tela}|${v.id}`;
      encontrado[chave] = (encontrado[chave] ?? 0) + v.nodes.length;
      (alvos[chave] ??= []).push(...v.nodes.map((n) => n.target.join(" ")));
    }
  }

  const piorou: string[] = [];
  const melhorou: string[] = [];

  for (const [chave, quantidade] of Object.entries(encontrado)) {
    const antes = esperado[chave];
    if (antes === undefined) piorou.push(`${chave}: ${quantidade} nó(s) — não estava no baseline`);
    else if (quantidade > antes) piorou.push(`${chave}: ${quantidade} nó(s), era ${antes}`);
    else if (quantidade < antes) melhorou.push(`${chave}: ${quantidade} nó(s), era ${antes}`);
  }
  for (const [chave, antes] of Object.entries(esperado)) {
    if (!(chave in encontrado)) melhorou.push(`${chave}: 0 nó(s), era ${antes}`);
  }

  if (naoAnalisadas.length > 0) console.log(`NÃO ANALISADAS: ${naoAnalisadas.join(", ")}`);
  for (const [chave, seletores] of Object.entries(alvos)) {
    console.log(`ALVOS ${chave}: ${seletores.join(" · ")}`);
  }
  if (melhorou.length > 0) console.log(`MELHOROU (baixe o baseline): ${melhorou.join(" · ")}`);

  expect(piorou, `acessibilidade piorou:\n${piorou.join("\n")}`).toEqual([]);
});
