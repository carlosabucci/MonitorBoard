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
const fixo = typeof process === "undefined" ? undefined : process.env.MB_MOCKS_AGORA;

/** O "agora" da demonstração: fixo quando `MB_MOCKS_AGORA` está definida. */
export function agora(): Date {
  return fixo ? new Date(fixo) : new Date();
}
