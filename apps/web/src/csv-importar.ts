/**
 * Importação de CSV (#871).
 *
 * A exportação (`csv.ts`) escreve; este arquivo lê. As duas pontas seguem a
 * mesma ideia: o formato é um só, e cada tela declara as colunas que conhece.
 *
 * Aqui não há DOM nem fetch: o texto entra, as linhas e os problemas saem. É o
 * que deixa a regra testável sem montar tela, e o que permite que a mesma
 * validação rode na pré-visualização e de novo no envio — a segunda vez é a que
 * vale, porque o arquivo pode ter sido trocado no meio.
 */

/** Limites declarados: acima disso a tela diz o número e não tenta importar. */
export const LIMITES = {
  /** 2 MB: planilha de time cabe com folga; arquivo maior é engano. */
  bytes: 2 * 1024 * 1024,
  /** 2.000 linhas: mais que isso é carga em lote, não importação de tela. */
  linhas: 2000,
} as const;

/** Uma linha boa, já mapeada para as chaves do formulário. */
export type LinhaLida = {
  /** Número da linha no arquivo, contando o cabeçalho: é o que a pessoa vê no relatório. */
  linha: number;
  valores: Record<string, string>;
};

/** O que impede a linha de entrar. */
export type ProblemaDaLinha = {
  linha: number;
  campo?: string;
  motivo: string;
};

export type ResultadoDaLeitura = {
  /** Cabeçalho como veio, sem BOM e sem espaços nas pontas. */
  cabecalho: string[];
  linhas: LinhaLida[];
  /** Problemas do arquivo inteiro ou de linhas que não puderam ser lidas. */
  problemas: ProblemaDaLinha[];
  /** Quantas linhas ficaram de fora por causa do limite. */
  ignoradas: number;
};

/**
 * Divide o texto em registros, respeitando aspas.
 *
 * CSV de verdade aceita separador, quebra de linha e aspas dentro do campo
 * quando ele está entre aspas, e aspas dobradas viram uma. Separador errado
 * (ponto e vírgula do Excel em pt-BR) não é adivinhado: quem chama informa.
 */
export function dividirLinhas(texto: string, separador = ","): string[][] {
  const semBom = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
  const registros: string[][] = [];
  let campo = "";
  let registro: string[] = [];
  let entreAspas = false;

  for (let i = 0; i < semBom.length; i++) {
    const caractere = semBom[i];

    if (entreAspas) {
      if (caractere === '"') {
        if (semBom[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          entreAspas = false;
        }
      } else {
        campo += caractere;
      }
      continue;
    }

    if (caractere === '"') {
      entreAspas = true;
    } else if (caractere === separador) {
      registro.push(campo);
      campo = "";
    } else if (caractere === "\n" || caractere === "\r") {
      if (caractere === "\r" && semBom[i + 1] === "\n") i++;
      registro.push(campo);
      registros.push(registro);
      registro = [];
      campo = "";
    } else {
      campo += caractere;
    }
  }

  if (campo.length > 0 || registro.length > 0) {
    registro.push(campo);
    registros.push(registro);
  }

  // Linha em branco no fim do arquivo não é registro.
  return registros.filter((linha) => linha.some((celula) => celula.trim() !== ""));
}

/** Lê o texto e devolve cabeçalho, linhas cruas e o que impede de usar o arquivo. */
export function lerCsv(texto: string, separador = ",", maximo: number = LIMITES.linhas): ResultadoDaLeitura {
  const registros = dividirLinhas(texto, separador);
  const problemas: ProblemaDaLinha[] = [];

  if (registros.length === 0) {
    return { cabecalho: [], linhas: [], problemas: [{ linha: 0, motivo: "O arquivo está vazio." }], ignoradas: 0 };
  }

  const cabecalho = registros[0]!.map((titulo) => titulo.trim());
  const corpo = registros.slice(1);
  const usadas = corpo.slice(0, maximo);
  const ignoradas = corpo.length - usadas.length;

  if (ignoradas > 0) {
    problemas.push({
      linha: maximo + 1,
      motivo: `O arquivo tem ${corpo.length} linhas e o limite é ${maximo}. As ${ignoradas} últimas ficaram de fora.`,
    });
  }

  const linhas: LinhaLida[] = [];
  usadas.forEach((celulas, indice) => {
    const linha = indice + 2; // 1 é o cabeçalho, e a pessoa conta a partir de 1
    if (celulas.length !== cabecalho.length) {
      const contagem = (n: number) => `${n} ${n === 1 ? "coluna" : "colunas"}`;
      problemas.push({
        linha,
        motivo: `Tem ${contagem(celulas.length)} e o cabeçalho tem ${contagem(cabecalho.length)}.`,
      });
      return;
    }
    const valores: Record<string, string> = {};
    cabecalho.forEach((titulo, coluna) => {
      valores[titulo] = (celulas[coluna] ?? "").trim();
    });
    linhas.push({ linha, valores });
  });

  return { cabecalho, linhas, problemas, ignoradas };
}

/** Coluna que a tela espera no arquivo. */
export type ColunaEsperada = {
  /** Chave usada no formulário e na API. */
  chave: string;
  /** Título que a tela mostra no mapeamento. */
  titulo: string;
  obrigatoria: boolean;
};

/** Chave da coluna → índice no cabeçalho. */
export type MapaDeColunas = Record<string, number>;

/**
 * Liga o cabeçalho do arquivo às colunas que a tela conhece.
 *
 * Primeiro tenta o título exato (sem ligar para maiúscula e acento); o que não
 * casar fica sem coluna e a tela pede para a pessoa escolher. Devolve o que
 * faltou, e não lança: mapeamento incompleto é conversa com quem está
 * importando, não erro de programação.
 */
/**
 * Outros nomes que a mesma coluna costuma ter na planilha de quem exporta de
 * outro sistema (#871). A planilha raramente chega com o cabeçalho que a tela
 * usa: `Email`, `E-mail`, `mail` e `correio eletrônico` são a mesma coisa, e
 * exigir que a pessoa renomeie a coluna antes de importar é trabalho que a tela
 * pode poupar. Sempre em minúsculas e sem acento — a comparação normaliza.
 */
const SINONIMOS: Record<string, string[]> = {
  nome: ["nome", "name", "nome completo", "full name", "pessoa", "colaborador", "colaboradora"],
  email: ["email", "e-mail", "e mail", "mail", "correio eletronico", "endereco de email"],
  dept: ["dept", "departamento", "department", "area", "equipe", "time", "setor", "team"],
  titulo: ["titulo", "title", "tarefa", "task", "assunto", "nome da tarefa", "descricao"],
  projeto: ["projeto", "project", "projeto atual", "project name"],
  responsavel: ["responsavel", "assignee", "owner", "dono", "pessoa responsavel", "assigned to"],
  prazo: ["prazo", "deadline", "due date", "vencimento", "data de entrega", "data"],
};

export function mapearColunas(
  cabecalho: string[],
  esperadas: ColunaEsperada[],
  escolhido: MapaDeColunas = {},
): { mapa: MapaDeColunas; faltando: ColunaEsperada[] } {
  const normalizar = (texto: string) =>
    texto
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  const mapa: MapaDeColunas = { ...escolhido };

  for (const coluna of esperadas) {
    if (mapa[coluna.chave] !== undefined) continue;
    // O título da tela e os sinônimos valem igual: a primeira coluna do arquivo
    // que casa com qualquer um deles é a coluna daquele campo.
    const aceitos = new Set([normalizar(coluna.titulo), ...(SINONIMOS[coluna.chave] ?? []).map(normalizar)]);
    const indice = cabecalho.findIndex((titulo) => aceitos.has(normalizar(titulo)));
    if (indice >= 0) mapa[coluna.chave] = indice;
  }

  const faltando = esperadas.filter((coluna) => mapa[coluna.chave] === undefined);
  return { mapa, faltando };
}

/**
 * Valida as linhas lidas contra o mapeamento.
 *
 * `validar` é da tela: só ela sabe o que é e-mail válido, qual campo é data e
 * qual é opcional. A função devolve boas e ruins **juntas**, com o motivo e o
 * número da linha, porque importar metade calada é o pior resultado possível.
 */
export function validarLinhas(
  linhas: LinhaLida[],
  mapa: MapaDeColunas,
  validar: (valores: Record<string, string>, linha: number) => ProblemaDaLinha[],
): { boas: LinhaLida[]; ruins: ProblemaDaLinha[] } {
  const boas: LinhaLida[] = [];
  const ruins: ProblemaDaLinha[] = [];

  for (const linha of linhas) {
    const valores: Record<string, string> = {};
    for (const [chave, indice] of Object.entries(mapa)) {
      const titulo = Object.keys(linha.valores)[indice];
      valores[chave] = titulo === undefined ? "" : (linha.valores[titulo] ?? "");
    }

    const problemas = validar(valores, linha.linha);
    if (problemas.length > 0) {
      ruins.push(...problemas);
      continue;
    }
    boas.push({ linha: linha.linha, valores });
  }

  return { boas, ruins };
}

/** O que fazer quando a chave da linha já existe no destino. */
export type EscolhaEmDuplicata = "pular" | "atualizar";

/**
 * Separa o que entra do que já existe.
 *
 * A escolha é explícita e vem da tela: pular é o padrão, porque atualizar em
 * massa sem pedir é o tipo de coisa que ninguém perdoa. Devolve também o que
 * seria pulado, para o relatório dizer quantas linhas ficaram de fora e por quê.
 */
export function separarDuplicatas(
  linhas: LinhaLida[],
  chave: (valores: Record<string, string>) => string,
  existentes: Set<string>,
  escolha: EscolhaEmDuplicata = "pular",
): { novas: LinhaLida[]; atualizacoes: LinhaLida[]; puladas: LinhaLida[] } {
  const novas: LinhaLida[] = [];
  const atualizacoes: LinhaLida[] = [];
  const puladas: LinhaLida[] = [];
  const vistas = new Set<string>();

  for (const linha of linhas) {
    const identificador = chave(linha.valores).trim().toLowerCase();
    const jaExiste = existentes.has(identificador) || vistas.has(identificador);
    vistas.add(identificador);

    if (!jaExiste) {
      novas.push(linha);
    } else if (escolha === "atualizar") {
      atualizacoes.push(linha);
    } else {
      puladas.push(linha);
    }
  }

  return { novas, atualizacoes, puladas };
}
