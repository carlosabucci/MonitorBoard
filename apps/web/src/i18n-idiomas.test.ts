import { describe, expect, it } from "vitest";
import { dicionarioCompleto, IDIOMAS, type ChaveTexto } from "@monitorboard/i18n";

/**
 * Os três idiomas conferidos de uma vez.
 *
 * O tipo garante que toda chave tem pt, en e es; o que ele não vê é o conteúdo.
 * E o conteúdo já falhou das duas formas: o bloco inteiro do Pulse estava
 * copiado do português nas três colunas, e há texto em inglês com o placeholder
 * trocado por um número escrito à mão. Nenhum dos dois quebra o build, os dois
 * aparecem na tela.
 */
/** Os três idiomas vêm por `import()` agora; o teste carrega todos antes de conferir. */
const DICIONARIO = await dicionarioCompleto();
const CHAVES = Object.keys(DICIONARIO) as ChaveTexto[];

/**
 * Termos que são a mesma palavra em inglês: nome de produto, sigla e palavra
 * que o português já usa assim. Não é tradução faltando.
 */
const MESMA_PALAVRA_EM_INGLES = new Set<ChaveTexto>([
  "tarefas.coluna.status",
  "projetos.filtro.status",
  "projetos.coluna.status",
  "relatorios.coluna.status",
  "gestao.coluna.status",
  "prioridade.normal",
  "contratacao.urgencia.normal",
  "relatorios.area.total",
  "feedback.tipo.total",
  "feedback.coluna.total",
  "financeiro.categorias.total",
  "financeiro.coluna.status",
  "recrutamento.kpi.gap",
  "recrutamento.coluna.gap",
  "pulse.kpi.enps",
  "pulse.titulo",
  // O exemplo do formato ISO é a mesma data escrita do mesmo jeito nos três
  // idiomas: é o formato que não muda com idioma, e é por isso que existe.
  "preferencias.conta.formatoData.iso",
  "pulse.coluna.kudos",
  "feedback.titulo",
  "feedback.kpi.bugs",
  "feedback.tipo.bug",
  "okrs.titulo",
  // A seta do histórico de etapa é a mesma nos três idiomas: só os dois
  // nomes de etapa mudam, e eles são variáveis.
  "vaga.historico.moveu",
  // Marca: LinkedIn se escreve assim nas três línguas.
  "candidato.origem.linkedin",
  "equipe.papel.owner",
  "equipe.papel.admin",
  "equipe.papel.techLead",
  "calendario.visao.agenda",
  "financeiro.coluna.score",
  "financeiro.precos.porHora",
  "entrada.campo.email",
  "nav.okr",
  "nav.pulse",
  "nav.feedback",
  "painel.coluna.status",
  // Siglas de contrato: são a mesma sigla nos três idiomas.
  "contratacao.contrato.clt",
  "contratacao.contrato.w2",
  "contratacao.contrato.1099",
  "contratacao.contrato.c2c",
  // A tecla Esc se chama Esc nos três idiomas.
  "casca.paleta.teclaEsc",
]);

/**
 * O que só existe em português: a ortografia (ã, õ, ç, ão, nh, lh) e as
 * palavras que o espanhol não usa. O espanhol tem palavra idêntica ao português
 * aos montes ("Total", "Área", "Filtros"), então a regra não pode ser "igual ao
 * pt"; é esta lista, que só pega texto que ficou sem tradução.
 */
const MARCA_DO_PORTUGUES =
  /[ãõç]|\b(não|com|sem|uma|isso|aqui|também|então|já|só|pela|pelo|aos|você|seu|sua|mês|até|após|além)\b|\w(ões|ção|ário|ício|ência|nha|nho|lha|lho)\b/i;

/**
 * Palavra que é do português e não do espanhol nem do inglês: é onde a tradução
 * copiada do pt aparece sem acento que denuncie ("comentários" já é
 * "comentarios", "resumo" é "resumen").
 */
const PALAVRA_SO_DO_PORTUGUES =
  /\b(comentários|comentário|resumo|leituras|menções|fuso|início|endereço|senha|equipe|usuário|relatório|tarefas|projetos|configurações|preferências|painel)\b/i;

/**
 * Nome de variável não é prosa: `{atalho}` termina em "lho" e caía na regra de
 * palavra portuguesa, acusando uma tradução inglesa que estava certa. O texto
 * conferido é o da frase, com os `{...}` fora.
 */
function semVariaveis(texto: string): string {
  return texto.replace(/\{\w+\}/g, "");
}

function sobrouPortugues(texto: string): boolean {
  const prosa = semVariaveis(texto);
  return MARCA_DO_PORTUGUES.test(prosa) || PALAVRA_SO_DO_PORTUGUES.test(prosa);
}

function variaveis(t: string): string {
  return [...t.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1])
    .sort()
    .join(",");
}

describe("dicionário", () => {
  it("tem as mesmas variáveis nos três idiomas", () => {
    const divergentes = CHAVES.filter((chave) => {
      const base = variaveis(DICIONARIO[chave].pt);
      return IDIOMAS.some(({ valor }) => variaveis(DICIONARIO[chave][valor]) !== base);
    }).map((chave) => `${chave}: ${JSON.stringify(DICIONARIO[chave])}`);

    expect(divergentes).toEqual([]);
  });

  it("não repete o texto em português na coluna do inglês", () => {
    const iguais = CHAVES.filter(
      (chave) => DICIONARIO[chave].en === DICIONARIO[chave].pt && !MESMA_PALAVRA_EM_INGLES.has(chave),
    ).map((chave) => `${chave}: ${DICIONARIO[chave].en}`);

    expect(iguais).toEqual([]);
  });

  it("não deixa texto em português no inglês nem no espanhol", () => {
    // Endereço de email não é frase: o `.com` do exemplo batia na regra de
    // "com" como palavra do português. Placeholder com "@" é dado.
    const ehEndereco = (texto: string) => texto.includes("@");

    const sobrou = CHAVES.flatMap((chave) =>
      (["en", "es"] as const)
        .filter((idioma) => !ehEndereco(DICIONARIO[chave][idioma]) && sobrouPortugues(DICIONARIO[chave][idioma]))
        .map((idioma) => `${chave}.${idioma}: ${DICIONARIO[chave][idioma]}`),
    );

    expect(sobrou).toEqual([]);
  });
});
