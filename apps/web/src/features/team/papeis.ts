import type { ChaveSemVariaveis } from "@monitorboard/i18n";
import type { PapelEquipe, SituacaoConta } from "./team-page";

/**
 * Rótulo de papel e de situação da conta, em chave de i18n.
 *
 * Fica fora do `team-page.tsx` porque um arquivo que exporta componente e
 * constante quebra o fast refresh; a página da pessoa usa os mesmos rótulos.
 */
export const CHAVE_PAPEL: Record<PapelEquipe, ChaveSemVariaveis> = {
  owner: "equipe.papel.owner",
  admin: "equipe.papel.admin",
  manager: "equipe.papel.manager",
  techLead: "equipe.papel.techLead",
  pessoas: "equipe.papel.pessoas",
  recrutamento: "equipe.papel.recrutamento",
  financeiro: "equipe.papel.financeiro",
  membro: "equipe.papel.membro",
};

export const CHAVE_SITUACAO: Record<SituacaoConta, ChaveSemVariaveis> = {
  ativo: "equipe.situacao.ativo",
  suspenso: "equipe.situacao.suspenso",
  pendente: "equipe.situacao.pendente",
};
