/**
 * Dados de demonstração do Financeiro — **só para teste e para o catálogo de
 * desenvolvimento**.
 *
 * Antes viviam em `Financeiro.tsx` como `default` de prop, e por isso entravam
 * no chunk de produção (auditoria, ~2,8 kB) mesmo sem nunca serem usados: a
 * tela real recebe os dados de `montarFinanceiro` e, enquanto não recebe,
 * mostra o estado de carregamento. `UiCatalog` só existe em `import.meta.env.DEV`
 * (`main.tsx`), então nada disto chega ao app publicado.
 */
import type { CategoriaDespesa, Lancamento, MesFinanceiro, PessoaCusto } from "./Financeiro";

export const MESES_DEMO: MesFinanceiro[] = [
  { rotulo: "Jul", receita: 62000, despesa: 40200 },
  { rotulo: "Ago", receita: 64200, despesa: 41100 },
  { rotulo: "Set", receita: 66800, despesa: 42300 },
  { rotulo: "Out", receita: 70400, despesa: 44200 },
  { rotulo: "Nov", receita: 77600, despesa: 47100 },
  { rotulo: "Dez", receita: 84200, despesa: 51480 },
];

export const CATEGORIAS_DEMO: CategoriaDespesa[] = [
  { id: "c1", rotulo: "Pessoal", valor: 32700 },
  { id: "c2", rotulo: "Ferramentas", valor: 8860 },
  { id: "c3", rotulo: "Infra", valor: 4520 },
  { id: "c4", rotulo: "Marketing", valor: 3400 },
  { id: "c5", rotulo: "Impostos", valor: 2160 },
];

/**
 * O conteúdo de demonstração, com as datas em ISO como a API manda.
 *
 * Antes eram strings prontas ("28 dez"): a demo ficava fora da preferência de
 * formato de data (#73). Quem formata é a célula, no render.
 */
export const LANCAMENTOS_DEMO: Lancamento[] = [
  { id: "l1", data: "2026-12-28", descricao: "Assinatura Render", categoria: "Infra", tipo: "saida", valor: 1240 },
  { id: "l2", data: "2026-12-27", descricao: "Contrato Inserth · mensal", categoria: "Receita", tipo: "entrada", valor: 42000 },
  { id: "l3", data: "2026-12-26", descricao: "Figma · 12 assentos", categoria: "Ferramentas", tipo: "saida", valor: 3480 },
  { id: "l4", data: "2026-12-24", descricao: "Consultoria de arquitetura", categoria: "Serviços", tipo: "saida", valor: 8900 },
  { id: "l5", data: "2026-12-22", descricao: "Contrato Studio Norte", categoria: "Receita", tipo: "entrada", valor: 18400 },
  { id: "l6", data: "2026-12-20", descricao: "Folha de dezembro", categoria: "Pessoal", tipo: "saida", valor: 32700 },
];

export const PESSOAS_DEMO: PessoaCusto[] = [
  { id: "p1", nome: "Marina Prado", cargo: "Design lead", score: 88, salario: 12400, mercado: 13000 },
  { id: "p2", nome: "Rafael Nunes", cargo: "Eng. sênior", score: 92, salario: 15800, mercado: 15200 },
  { id: "p3", nome: "Bia Ferraz", cargo: "Produto", score: 84, salario: 11600, mercado: 10400 },
  { id: "p4", nome: "Lucas Campos", cargo: "Eng. pleno", score: 76, salario: 8900, mercado: 9600 },
];

