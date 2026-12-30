import { useEffect, useMemo, useRef, useState } from "react";
import { texto } from "@monitorboard/i18n";
import { filtrarComandos, type Comando } from "./comandos";

export type PaletaDeComandosProps = {
  aberta: boolean;
  comandos: Comando[];
  aoFechar: () => void;
  /** Nome acessível do diálogo. */
  rotulo?: string;
};

/**
 * Paleta de comandos (#869).
 *
 * O teclado é o caminho principal: seta escolhe, Enter executa, Esc fecha. O
 * foco entra no campo ao abrir e volta para onde estava ao fechar — quem abriu
 * de um botão não pode ser jogado para o começo da página.
 *
 * Acessibilidade: é um `dialog` modal com nome, a lista é um `listbox` e o item
 * destacado é apontado pelo `aria-activedescendant` do campo, que é como leitor
 * de tela anuncia a opção sem tirar o foco do lugar onde se digita.
 */
export function PaletaDeComandos({
  aberta,
  comandos,
  aoFechar,
  rotulo = texto("casca.paleta"),
}: PaletaDeComandosProps) {
  const [busca, setBusca] = useState("");
  const [indice, setIndice] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const deOndeVim = useRef<HTMLElement | null>(null);

  const filtrados = useMemo(() => filtrarComandos(comandos, busca), [comandos, busca]);
  const atual = filtrados[indice];

  useEffect(() => {
    if (!aberta) return;

    deOndeVim.current = document.activeElement as HTMLElement | null;
    setBusca("");
    setIndice(0);
    campo.current?.focus();

    return () => {
      // Devolve o foco para quem abriu a paleta.
      deOndeVim.current?.focus?.();
    };
  }, [aberta]);

  useEffect(() => {
    setIndice(0);
  }, [busca]);

  if (!aberta) return null;

  const executar = (comando: Comando | undefined) => {
    if (!comando) return;
    aoFechar();
    comando.executar();
  };

  const aoTeclar = (evento: React.KeyboardEvent<HTMLInputElement>) => {
    const ultimo = filtrados.length - 1;

    switch (evento.key) {
      case "ArrowDown":
        evento.preventDefault();
        setIndice((i) => (i >= ultimo ? 0 : i + 1));
        break;
      case "ArrowUp":
        evento.preventDefault();
        setIndice((i) => (i <= 0 ? ultimo : i - 1));
        break;
      case "Home":
        evento.preventDefault();
        setIndice(0);
        break;
      case "End":
        evento.preventDefault();
        setIndice(Math.max(ultimo, 0));
        break;
      case "Enter":
        evento.preventDefault();
        executar(atual);
        break;
      case "Escape":
        evento.preventDefault();
        aoFechar();
        break;
      case "Tab":
        // O foco fica preso na paleta enquanto ela está aberta.
        evento.preventDefault();
        break;
      default:
        break;
    }
  };

  return (
    <div className="paleta-fundo" onMouseDown={aoFechar}>
      <div
        className="paleta"
        role="dialog"
        aria-modal="true"
        aria-label={rotulo}
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <input
          ref={campo}
          className="paleta-campo"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="paleta-lista"
          aria-autocomplete="list"
          aria-activedescendant={atual ? `paleta-comando-${atual.id}` : undefined}
          aria-label={texto("casca.paleta.buscar")}
          placeholder={texto("casca.paleta.dica")}
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
          onKeyDown={aoTeclar}
        />

        {filtrados.length === 0 ? (
          <p className="paleta-vazio">{texto("casca.paleta.vazio")}</p>
        ) : (
          <ul id="paleta-lista" className="paleta-lista" role="listbox" aria-label={texto("casca.paleta")}>
            {filtrados.map((comando, i) => (
              <li
                key={comando.id}
                id={`paleta-comando-${comando.id}`}
                role="option"
                aria-selected={i === indice}
                className={`paleta-item${i === indice ? " paleta-item-ativo" : ""}`}
                onMouseEnter={() => setIndice(i)}
                onMouseDown={(evento) => {
                  evento.preventDefault();
                  executar(comando);
                }}
              >
                <span className="paleta-grupo">{comando.grupo}</span>
                <span className="paleta-titulo">{comando.titulo}</span>
                {comando.atalho ? <span className="paleta-atalho">{comando.atalho}</span> : null}
              </li>
            ))}
          </ul>
        )}

        {/* O leitor de tela precisa saber quantos resultados existem sem varrer a lista. */}
        <p className="sr-only" aria-live="polite">
          {filtrados.length === 0
            ? texto("casca.paleta.vazioAnuncio")
            : filtrados.length === 1
              ? texto("casca.paleta.umComando")
              : `${filtrados.length} ${texto("casca.paleta.comandos")}`}
        </p>
      </div>
    </div>
  );
}
