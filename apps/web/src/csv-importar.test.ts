/**
 * Leitura de CSV para importação (#871).
 *
 * Os quatro arquivos que o critério de aceite pede: cabeçalho certo, coluna
 * faltando, linha inválida no meio e duplicata. O resto é o que dá para provar
 * sem tela: aspas, BOM, separador e limite de linhas.
 */
import { describe, expect, it } from "vitest";
import {
  dividirLinhas,
  lerCsv,
  mapearColunas,
  separarDuplicatas,
  validarLinhas,
  type ColunaEsperada,
} from "./csv-importar";

const COLUNAS: ColunaEsperada[] = [
  { chave: "nome", titulo: "Nome", obrigatoria: true },
  { chave: "email", titulo: "E-mail", obrigatoria: true },
  { chave: "dept", titulo: "Área", obrigatoria: false },
];

const validarPessoa = (valores: Record<string, string>, linha: number) => {
  const problemas = [];
  if (!valores.nome) problemas.push({ linha, campo: "nome", motivo: "Nome vazio." });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(valores.email ?? "")) {
    problemas.push({ linha, campo: "email", motivo: "E-mail inválido." });
  }
  return problemas;
};

describe("divisão em registros", () => {
  it("respeita aspas, separador e quebra de linha dentro do campo", () => {
    const texto = 'nome,email\n"Silva, Ana",ana@exemplo.com\n"Duas\nlinhas",b@exemplo.com';
    expect(dividirLinhas(texto)).toEqual([
      ["nome", "email"],
      ["Silva, Ana", "ana@exemplo.com"],
      ["Duas\nlinhas", "b@exemplo.com"],
    ]);
  });

  it("aspas dobradas viram uma aspa", () => {
    expect(dividirLinhas('a,b\n"diz ""oi""",x')[1]).toEqual(['diz "oi"', "x"]);
  });

  it("tira o BOM que o Excel põe", () => {
    expect(dividirLinhas("\uFEFFnome,email")[0]).toEqual(["nome", "email"]);
  });

  it("aceita ponto e vírgula quando a tela pede", () => {
    expect(dividirLinhas("nome;email\nAna;ana@exemplo.com", ";")[1]).toEqual(["Ana", "ana@exemplo.com"]);
  });

  it("linha em branco no fim não é registro", () => {
    expect(dividirLinhas("a,b\n1,2\n\n")).toHaveLength(2);
  });
});

describe("leitura do arquivo", () => {
  it("cabeçalho certo: devolve as linhas mapeadas pelo título", () => {
    const { cabecalho, linhas, problemas } = lerCsv("Nome,E-mail\nAna,ana@exemplo.com\nBruno,b@exemplo.com");
    expect(cabecalho).toEqual(["Nome", "E-mail"]);
    expect(linhas).toEqual([
      { linha: 2, valores: { Nome: "Ana", "E-mail": "ana@exemplo.com" } },
      { linha: 3, valores: { Nome: "Bruno", "E-mail": "b@exemplo.com" } },
    ]);
    expect(problemas).toEqual([]);
  });

  it("linha com número de colunas diferente volta como problema, com o número da linha", () => {
    const { linhas, problemas } = lerCsv("Nome,E-mail\nAna,ana@exemplo.com\nBruno");
    expect(linhas).toHaveLength(1);
    expect(problemas[0]).toMatchObject({ linha: 3 });
    expect(problemas[0]!.motivo).toMatch(/1 coluna e o cabeçalho tem 2 colunas/);
  });

  it("arquivo vazio diz isso em vez de fingir sucesso", () => {
    const { linhas, problemas } = lerCsv("");
    expect(linhas).toEqual([]);
    expect(problemas[0]!.motivo).toMatch(/vazio/);
  });

  it("acima do limite de linhas, importa o começo e avisa o que ficou de fora", () => {
    const texto = ["Nome", ...Array.from({ length: 5 }, (_, i) => `Pessoa ${i}`)].join("\n");
    const { linhas, ignoradas, problemas } = lerCsv(texto, ",", 3);
    expect(linhas).toHaveLength(3);
    expect(ignoradas).toBe(2);
    expect(problemas[0]!.motivo).toMatch(/limite é 3/);
  });
});

describe("mapeamento de coluna", () => {
  it("casa pelo título, sem ligar para acento e maiúscula", () => {
    const { mapa, faltando } = mapearColunas(["nome", "E-MAIL", "area"], COLUNAS);
    expect(mapa).toEqual({ nome: 0, email: 1, dept: 2 });
    expect(faltando).toEqual([]);
  });

  /**
   * A planilha raramente chega com o cabeçalho que a tela usa (#871). Estes são
   * os nomes que o mesmo campo costuma ter em inglês, em português e no jeito
   * que o Excel exporta: sem eles, quem importa renomeia a coluna à mão.
   */
  it("reconhece o cabeçalho em inglês", () => {
    const { mapa, faltando } = mapearColunas(["Name", "Email", "Department"], COLUNAS);
    expect(mapa).toEqual({ nome: 0, email: 1, dept: 2 });
    expect(faltando).toEqual([]);
  });

  it("reconhece os apelidos em português: nome completo, correio, setor", () => {
    const { mapa, faltando } = mapearColunas(["Nome completo", "Correio eletrônico", "Setor"], COLUNAS);
    expect(mapa).toEqual({ nome: 0, email: 1, dept: 2 });
    expect(faltando).toEqual([]);
  });

  it("com duas colunas que servem, vale a primeira do arquivo", () => {
    const { mapa } = mapearColunas(["Name", "Nome", "Email"], COLUNAS);
    expect(mapa.nome).toBe(0);
  });

  it("nas tarefas, reconhece título, projeto, responsável e prazo em inglês", () => {
    const colunasTarefa: ColunaEsperada[] = [
      { chave: "titulo", titulo: "Título", obrigatoria: true },
      { chave: "projeto", titulo: "Projeto", obrigatoria: false },
      { chave: "responsavel", titulo: "Responsável", obrigatoria: false },
      { chave: "prazo", titulo: "Prazo", obrigatoria: false },
    ];
    const { mapa, faltando } = mapearColunas(["Task", "Project", "Assignee", "Due date"], colunasTarefa);
    expect(mapa).toEqual({ titulo: 0, projeto: 1, responsavel: 2, prazo: 3 });
    expect(faltando).toEqual([]);
  });

  it("coluna faltando volta na lista, para a tela pedir", () => {
    const { mapa, faltando } = mapearColunas(["Nome"], COLUNAS);
    expect(mapa).toEqual({ nome: 0 });
    expect(faltando.map((c) => c.chave)).toEqual(["email", "dept"]);
  });

  it("escolha manual da pessoa vence o palpite pelo título", () => {
    const { mapa } = mapearColunas(["Nome", "Contato"], COLUNAS, { email: 1 });
    expect(mapa.email).toBe(1);
  });
});

describe("validação por linha", () => {
  const arquivo = lerCsv("Nome,E-mail\nAna,ana@exemplo.com\nBruno,bruno-arroba\nCarla,carla@exemplo.com");

  it("linha inválida no meio não impede as outras de entrarem", () => {
    const { mapa } = mapearColunas(arquivo.cabecalho, COLUNAS);
    const { boas, ruins } = validarLinhas(arquivo.linhas, mapa, validarPessoa);

    expect(boas.map((l) => l.valores.nome)).toEqual(["Ana", "Carla"]);
    expect(ruins).toEqual([{ linha: 3, campo: "email", motivo: "E-mail inválido." }]);
  });

  it("o relatório diz o número da linha como a pessoa conta no arquivo", () => {
    const { mapa } = mapearColunas(arquivo.cabecalho, COLUNAS);
    const { ruins } = validarLinhas(arquivo.linhas, mapa, validarPessoa);
    expect(ruins[0]!.linha).toBe(3);
  });
});

describe("duplicata", () => {
  const arquivo = lerCsv(
    "Nome,E-mail\nAna,ana@exemplo.com\nAna de novo,ANA@exemplo.com\nBruno,b@exemplo.com",
  );
  const { mapa } = mapearColunas(arquivo.cabecalho, COLUNAS);
  // A duplicata é conferida depois da validação: é ali que as chaves viram as do
  // formulário (nome, email), e não os títulos do arquivo.
  const { boas } = validarLinhas(arquivo.linhas, mapa, validarPessoa);
  const chave = (valores: Record<string, string>) => valores.email ?? "";
  const existentes = new Set(["ana@exemplo.com"]);

  it("pular é o padrão: o que já existe não entra nem se repete dentro do arquivo", () => {
    const { novas, atualizacoes, puladas } = separarDuplicatas(boas, chave, existentes);
    expect(novas.map((l) => l.valores.nome)).toEqual(["Bruno"]);
    expect(atualizacoes).toEqual([]);
    expect(puladas.map((l) => l.linha)).toEqual([2, 3]);
  });

  it("atualizar manda as duplicatas para a lista de atualização", () => {
    const { novas, atualizacoes } = separarDuplicatas(boas, chave, existentes, "atualizar");
    expect(novas.map((l) => l.valores.nome)).toEqual(["Bruno"]);
    expect(atualizacoes.map((l) => l.linha)).toEqual([2, 3]);
  });

  it("a chave é da tela: e-mail de pessoa, título mais projeto de tarefa", () => {
    const titulos = lerCsv("Título,Projeto\nRevisar contrato,API\nRevisar contrato,API");
    const { boas } = validarLinhas(titulos.linhas, { titulo: 0, projeto: 1 }, () => []);
    const porTituloEProjeto = (v: Record<string, string>) => `${v.titulo}|${v.projeto}`;
    const { novas, puladas } = separarDuplicatas(boas, porTituloEProjeto, new Set());
    expect(novas.map((l) => l.linha)).toEqual([2]);
    expect(puladas.map((l) => l.linha)).toEqual([3]);
  });
});
