/**
 * Mensagem de erro da API → chave do i18n.
 *
 * A API responde em pt-BR (o contrato está na #20 §2.1). O app não mostra esse
 * texto cru: ele mapeia a mensagem para uma chave e mostra no idioma do usuário.
 * Quando a mensagem não está no mapa, o texto da API é o fallback — melhor um
 * recado em português do que "Erro 400" na tela.
 *
 * Regra para quem acrescenta erro na API: mensagem nova entra aqui e no
 * dicionário no mesmo PR. O teste cobra isso: o mapa só pode apontar para chave
 * que existe, e as mensagens conhecidas precisam ter tradução.
 */
import { texto, type ChaveSemVariaveis, type Idioma } from "@monitorboard/i18n";

/** Mensagem exata da API → chave. Comparação sem espaços nas pontas. */
export const CHAVE_POR_ERRO: Record<string, ChaveSemVariaveis> = {
  "Email ou senha incorretos": "erro.login.invalido",
  "Conta suspensa. Entre em contato com o administrador.": "erro.conta.suspensa",
  "Conta bloqueada por excesso de tentativas. Tente novamente em 15 minutos.": "erro.conta.bloqueada",
  "Email já cadastrado": "erro.email.jaCadastrado",
  "Código de convite inválido": "erro.convite.invalido",
  "Código de convite já utilizado": "erro.convite.usado",
  "Código de convite revogado": "erro.convite.revogado",
  "Código de convite expirado": "erro.convite.expirado",
  "Código de convite não está mais disponível. Solicite um novo.": "erro.convite.usado",
  "Código de verificação incorreto.": "erro.codigo.incorreto",
  "Código 2FA inválido": "erro.codigo.incorreto",
  "Código inválido": "erro.codigo.incorreto",
  "Senha atual incorreta": "erro.senha.atualIncorreta",
  "Sessão expirada. Faça login novamente.": "erro.sessao.expirada",
  "Sessão inválida. Faça login novamente.": "erro.sessao.expirada",
  "Sessão inválida ou expirada": "erro.sessao.expirada",
  "Token expirado ou inválido. Refaça o cadastro.": "erro.sessao.expirada",
  "Token inválido ou expirado": "erro.sessao.expirada",
  "Cargo sem permissão para este recurso": "erro.permissao",
  "Seu cargo ainda não foi atribuído. Aguarde aprovação de um administrador.": "erro.cargo.pendente",
  "Não autorizado": "erro.naoAutorizado",
};

/**
 * Traduz a mensagem da API. Sem mapeamento, devolve o texto original — a tela
 * mostra o recado da API em vez de um erro genérico.
 */
export function mensagemDeErro(mensagemApi: string, idioma: Idioma = "pt"): string {
  const chave = CHAVE_POR_ERRO[mensagemApi.trim()];
  return chave ? texto(chave, idioma) : mensagemApi;
}
