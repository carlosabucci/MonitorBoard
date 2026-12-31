import type { EtapaVaga, ModeloTrabalho, PeriodoRemuneracao, Senioridade, TipoDeContrato, VagaContratacao } from "./api";
import type { Candidato, Etapa } from "./Recrutamento";
import { textoPlural } from "./lib/i18n-plural";
import { idiomaEmUso, texto } from "@monitorboard/i18n";

/**
 * Traduz as vagas da API para os cartões do quadro de Contratação (#472).
 *
 * O quadro da referência tem quatro colunas e o servidor tem seis etapas: as
 * duas que sobram têm dono. `technical` é entrevista (a técnica é uma
 * entrevista) e `rejected` não aparece no quadro — a vaga saiu do processo, e
 * inventar coluna para ela seria redesenhar a tela.
 *
 * Função pura: dá para testar sem servidor.
 */

/** A coluna do quadro para a etapa do servidor: é o que o arrastar grava. */
export const ETAPA_PARA_STAGE: Record<Etapa, EtapaVaga> = {
  triagem: "screening",
  entrevista: "interview",
  proposta: "offer",
  contratado: "hired",
};

/**
 * Rótulo da urgência. A vaga nova guarda a chave estável (`alta`), que a tela
 * traduz; vaga antiga pode ter texto livre ("Normal"), e texto livre passa como
 * está — inventar tradução para dado que já está gravado seria pior.
 */
const CHAVE_DA_URGENCIA: Record<string, "contratacao.urgencia.baixa" | "contratacao.urgencia.normal" | "contratacao.urgencia.alta"> = {
  baixa: "contratacao.urgencia.baixa",
  normal: "contratacao.urgencia.normal",
  alta: "contratacao.urgencia.alta",
};

function rotuloDaUrgencia(urgencia: string): string {
  const chave = CHAVE_DA_URGENCIA[urgencia];
  return chave ? texto(chave) : urgencia;
}

/**
 * Rótulo do contrato (#952). É a mesma lista fechada do serviço: `clt` só
 * existe no Brasil, `w2` só nos Estados Unidos, e a vaga antiga não tem nenhum.
 */
const ROTULO_DO_CONTRATO: Record<TipoDeContrato, "contratacao.contrato.clt" | "contratacao.contrato.pj" | "contratacao.contrato.estagio" | "contratacao.contrato.temporario" | "contratacao.contrato.w2" | "contratacao.contrato.1099" | "contratacao.contrato.c2c"> = {
  clt: "contratacao.contrato.clt",
  pj: "contratacao.contrato.pj",
  estagio: "contratacao.contrato.estagio",
  temporario: "contratacao.contrato.temporario",
  w2: "contratacao.contrato.w2",
  "1099": "contratacao.contrato.1099",
  c2c: "contratacao.contrato.c2c",
};

const ROTULO_DO_PERIODO: Record<PeriodoRemuneracao, "contratacao.periodo.hora" | "contratacao.periodo.dia" | "contratacao.periodo.mes" | "contratacao.periodo.ano"> = {
  hora: "contratacao.periodo.hora",
  dia: "contratacao.periodo.dia",
  mes: "contratacao.periodo.mes",
  ano: "contratacao.periodo.ano",
};

/**
 * A faixa como a pessoa lê: "R$ 5.000–7.000 por mês", "US$ 60 por hora".
 *
 * O número é inteiro e a moeda é ISO 4217: quem formata é o `Intl`, com o
 * idioma da tela, para o símbolo e o separador de milhar saírem certos. Sem
 * valor não há linha — vaga antiga não mostra "R$ 0".
 */
/**
 * O rótulo do contrato, do modelo e da senioridade para quem mostra a vaga
 * fora do cartão (#963). As listas de chaves ficam aqui, num lugar só: a tela da
 * vaga não repete o mapa.
 */
export const rotuloDoContrato = (valor: TipoDeContrato): string => texto(ROTULO_DO_CONTRATO[valor]);
export const rotuloDoModelo = (valor: ModeloTrabalho): string => texto(ROTULO_DO_MODELO[valor]);
export const rotuloDaSenioridade = (valor: Senioridade): string => texto(ROTULO_DA_SENIORIDADE[valor]);

export function formatarRemuneracao(vaga: VagaContratacao): string | undefined {
  const { remuneracaoMin, remuneracaoMax, moeda, periodoRemuneracao } = vaga;
  if (remuneracaoMin == null && remuneracaoMax == null) return undefined;
  if (!moeda || !periodoRemuneracao) return undefined;
  const formatadorMoeda = new Intl.NumberFormat(idiomaEmUso(), {
    style: "currency",
    currency: moeda,
    maximumFractionDigits: 0,
  });
  // O teto da faixa vai sem o símbolo: "R$ 5.000–7.000", não "R$ 5.000–R$ 7.000".
  const formatadorNumero = new Intl.NumberFormat(idiomaEmUso(), { maximumFractionDigits: 0 });
  const valores = [remuneracaoMin, remuneracaoMax]
    .filter((valor): valor is number => valor != null)
    .map((valor, indice) => (indice === 0 ? formatadorMoeda.format(valor) : formatadorNumero.format(valor)));
  // `–` e não `-`: é faixa, não subtração.
  const faixa = valores.join("–");
  return `${faixa} ${texto(ROTULO_DO_PERIODO[periodoRemuneracao])}`;
}

/**
 * Onde a pessoa trabalha (#954). Presencial e híbrido levam a cidade junto: o
 * modelo sozinho não diz onde, e é isso que quem lê o cartão procura.
 */
const ROTULO_DO_MODELO: Record<ModeloTrabalho, "contratacao.modelo.remoto" | "contratacao.modelo.hibrido" | "contratacao.modelo.presencial"> = {
  remoto: "contratacao.modelo.remoto",
  hibrido: "contratacao.modelo.hibrido",
  presencial: "contratacao.modelo.presencial",
};

const ROTULO_DA_SENIORIDADE: Record<Senioridade, "contratacao.senioridade.estagio" | "contratacao.senioridade.junior" | "contratacao.senioridade.pleno" | "contratacao.senioridade.senior" | "contratacao.senioridade.especialista"> = {
  estagio: "contratacao.senioridade.estagio",
  junior: "contratacao.senioridade.junior",
  pleno: "contratacao.senioridade.pleno",
  senior: "contratacao.senioridade.senior",
  especialista: "contratacao.senioridade.especialista",
};

/** "Híbrido · Londrina", "Remoto", "Presencial · Curitiba". */
function modeloDaVaga(vaga: VagaContratacao): string | undefined {
  if (!vaga.modeloTrabalho) return undefined;
  const modelo = texto(ROTULO_DO_MODELO[vaga.modeloTrabalho]);
  return vaga.cidade ? `${modelo} · ${vaga.cidade}` : modelo;
}

/** "BR · SP": o país e a região da vaga, quando existem. */
function lugarDaVaga(vaga: VagaContratacao): string | undefined {
  const partes = [vaga.pais, vaga.regiao].filter((parte): parte is string => Boolean(parte));
  return partes.length > 0 ? partes.join(" · ") : undefined;
}

/** A etapa do servidor na coluna do quadro. `rejected` fica de fora (`null`). */
export function etapaDaVaga(stage: EtapaVaga): Etapa | null {
  switch (stage) {
    case "screening":
      return "triagem";
    case "technical":
    case "interview":
      return "entrevista";
    case "offer":
      return "proposta";
    case "hired":
      return "contratado";
    case "rejected":
      return null;
  }
}

export type DadosContratacao = {
  /** Os cartões do quadro, um por vaga em processo. */
  candidatos: Candidato[];
  /** Vagas abertas hoje, para o resumo do cabeçalho. */
  vagasAbertas: number;
};

export function montarContratacao(vagas: VagaContratacao[]): DadosContratacao {
  const candidatos: Candidato[] = [];

  for (const vaga of vagas) {
    const etapa = etapaDaVaga(vaga.stage);
    if (!etapa) continue;

    // O cartão mostra o que a vaga guarda (#952): quantos candidatos e a área
    // na linha de contexto, e a remuneração junto — é o que a pessoa procura
    // antes de abrir o anúncio. Contrato e lugar vão nas etiquetas.
    const remuneracao = formatarRemuneracao(vaga);
    const contrato = vaga.tipoContrato ? texto(ROTULO_DO_CONTRATO[vaga.tipoContrato]) : undefined;
    const lugar = lugarDaVaga(vaga);
    const modelo = modeloDaVaga(vaga);
    const senioridade = vaga.senioridade ? texto(ROTULO_DA_SENIORIDADE[vaga.senioridade]) : undefined;

    candidatos.push({
      id: vaga.id,
      vaga: vaga.title,
      etapa,
      meta: [
        `${textoPlural("contratacao.candidatosDaVaga", idiomaEmUso(), vaga.candidates)} · ${vaga.dept}`,
        remuneracao,
      ]
        .filter(Boolean)
        .join(" · "),
      tags: [vaga.dept, contrato, modelo, lugar, senioridade, rotuloDaUrgencia(vaga.urgency)].filter(
        (tag): tag is string => Boolean(tag),
      ),
      link: vaga.linkVaga ? { href: vaga.linkVaga, rotulo: texto("contratacao.vaga.verAnuncio") } : undefined,
      // A vaga não tem dono no schema: o avatar só aparece quando houver.
      donoNome: "",
      donoIniciais: "",
      // O selo usa o rótulo da etapa quando a vaga não traz estado próprio.
      status: "",
    });
  }

  return { candidatos, vagasAbertas: vagas.filter((vaga) => vaga.open).length };
}
