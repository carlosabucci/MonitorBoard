import { createContext } from "react";

/**
 * A casca está falando: o aviso de falha de fundo está de pé.
 *
 * O aviso da casca e a faixa do `ConteudoDaTela` usam a **mesma frase**
 * (`comum.apiIndisponivel`), então os dois juntos são dois `role="status"` com
 * o mesmo texto — o leitor de tela anuncia duas vezes e o Playwright quebra no
 * strict mode. Quem fala é a casca, que tem o "Tentar de novo" das buscas de
 * fundo de uma vez; a faixa da tela só entra quando não há ninguém falando.
 *
 * É contexto, e não prop, porque a decisão é da casca e atravessa uma dúzia de
 * telas: passar por prop faria cada página repassar um valor que não é dela.
 * Fica em arquivo próprio para o fast refresh não reclamar do export.
 */
export const AvisoDaCasca = createContext(false);
