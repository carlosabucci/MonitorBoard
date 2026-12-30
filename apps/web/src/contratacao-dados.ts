import type { EtapaVaga, VagaContratacao } from "./api";
import type { Candidato, Etapa } from "./Recrutamento";
import { textoPlural } from "./lib/i18n-plural";
import { idiomaEmUso } from "@monitorboard/i18n";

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

    candidatos.push({
      id: vaga.id,
      vaga: vaga.title,
      etapa,
      // O servidor não guarda modalidade nem data da próxima entrevista: o
      // cartão mostra o que existe (quantos candidatos e a área), nada além.
      meta: `${textoPlural("contratacao.candidatosDaVaga", idiomaEmUso(), vaga.candidates)} · ${vaga.dept}`,
      tags: [vaga.dept, vaga.urgency].filter((tag) => Boolean(tag)),
      // A vaga não tem dono no schema: o avatar só aparece quando houver.
      donoNome: "",
      donoIniciais: "",
      // O selo usa o rótulo da etapa quando a vaga não traz estado próprio.
      status: "",
    });
  }

  return { candidatos, vagasAbertas: vagas.filter((vaga) => vaga.open).length };
}
