import type { ReactNode } from "react";

/**
 * Navegação da lateral (#170).
 *
 * Os itens eram `<div onClick>`: só o mouse alcançava. Quem navega por teclado
 * pulava a navegação inteira — Tab ia da busca direto para o conteúdo — e o
 * leitor de tela não anunciava nem o grupo nem a tela atual, porque um `div`
 * não tem papel nem estado.
 *
 * Aqui o item é um `<button>` de verdade: entra na ordem do Tab, ativa com
 * Enter e Espaço de graça e aceita `aria-current="page"`. O grupo é um `<nav>`
 * com nome, então o leitor de tela anuncia "Navegação principal" e a pessoa
 * pode pular entre regiões em vez de atravessar 15 itens.
 */

export type ItemNavegacaoProps = {
  /** Texto visível do item; é também o nome acessível do botão. */
  rotulo: string;
  icone: ReactNode;
  /** Tela atual: vira `aria-current="page"`, além da classe do desenho. */
  ativo: boolean;
  contador?: number;
  classeContador?: string;
  aoAbrir: () => void;
  /** Carrega a tela antes do clique (hover, foco, toque). */
  aoPreaquecer?: () => void;
};

export function ItemNavegacao({
  rotulo,
  icone,
  ativo,
  contador,
  classeContador,
  aoAbrir,
  aoPreaquecer,
}: ItemNavegacaoProps) {
  return (
    <button
      type="button"
      className={`nav-link${ativo ? " active" : ""}`}
      aria-current={ativo ? "page" : undefined}
      onClick={aoAbrir}
      onMouseEnter={aoPreaquecer}
      onFocus={aoPreaquecer}
      onPointerDown={aoPreaquecer}
    >
      <span className="nav-icon" aria-hidden="true">
        {icone}
      </span>
      <span className="nav-link-label">{rotulo}</span>
      {contador != null && contador > 0 ? (
        <span className={`nav-count${classeContador ? ` ${classeContador}` : ""}`}>{contador}</span>
      ) : null}
    </button>
  );
}

export type GrupoNavegacaoProps = {
  /** Nome da região: é o que o leitor de tela anuncia ao entrar nela. */
  rotulo: string;
  children: ReactNode;
};

export function GrupoNavegacao({ rotulo, children }: GrupoNavegacaoProps) {
  return (
    <nav className="nav-group" aria-label={rotulo}>
      {children}
    </nav>
  );
}
