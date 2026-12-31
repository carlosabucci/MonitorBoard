/**
 * O instante que a demonstração trata como "agora".
 *
 * Os dados de demonstração são gerados em volta de "agora": o evento de hoje, o
 * mês corrente do calendário, "atualizado há 5 min", a série dos gráficos. Em
 * desenvolvimento isso é o relógio de verdade, e é o que continua valendo aqui.
 *
 * Na regressão visual tem de ser um instante fixo, e parar o relógio do
 * navegador não basta: quem monta o dado é o processo do servidor (o plugin de
 * demonstração do Vite), então com o relógio do Node correndo a foto de
 * referência muda sozinha à meia-noite do mesmo jeito. Quem fixa é a variável
 * `MB_MOCKS_AGORA` (ISO 8601), ligada pela config do Playwright visual.
 */

/**
 * O mínimo que este arquivo usa do processo do Node.
 *
 * O pacote de mocks é consumido da fonte pelo app (alias `@monitorboard/mocks`),
 * e o tsconfig do app não carrega os tipos de Node: escrever `process.env` aqui
 * compila só enquanto algum `@types/node` chega por dependência de outro pacote.
 * Tipar o acesso na mão tira essa sorte do caminho — e continua funcionando no
 * navegador, onde `process` simplesmente não existe.
 */
type ProcessoComEnv = { env?: Record<string, string | undefined> };

function instantePedido(): string | undefined {
  const processo = (globalThis as { process?: ProcessoComEnv }).process;
  return processo?.env?.MB_MOCKS_AGORA;
}

/** O "agora" da demonstração: fixo quando `MB_MOCKS_AGORA` está definida. */
export function agora(): Date {
  const fixo = instantePedido();
  if (!fixo) return new Date();

  const instante = new Date(fixo);
  // Variável torta não pode virar `Invalid Date` no meio de uma tela: falha
  // alto, no carregamento, com o valor na mensagem.
  if (Number.isNaN(instante.getTime())) {
    throw new Error(`MB_MOCKS_AGORA inválida: ${fixo}`);
  }
  return instante;
}
