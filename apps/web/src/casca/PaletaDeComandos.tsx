import { texto } from "@monitorboard/i18n";
import { Search } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Comando, filtrarComandos } from "./comandos";

export type PaletaDeComandosProps = {
  aberta: boolean;
  comandos: Comando[];
  aoFechar: () => void;
  /** Nome acessível do diálogo. */
  rotulo?: string;
};

/** Duração da saída, em ms. Espelha `--paleta-saida` no CSS. */
const SAIDA_MS = 140;

/**
 * Paleta de comandos (#869), vestida com o bloco `command-palette` do beUI
 * (#873).
 *
 * O teclado é o caminho principal: seta escolhe, Enter executa, Esc fecha. O
 * foco entra no campo ao abrir e volta para onde estava ao fechar — quem abriu
 * de um botão não pode ser jogado para o começo da página.
 *
 * Acessibilidade: é um `dialog` modal com nome, a lista é um `listbox` com um
 * `group` por seção, e o item destacado é apontado pelo `aria-activedescendant`
 * do campo, que é como leitor de tela anuncia a opção sem tirar o foco do lugar
 * onde se digita.
 *
 * O desenho e o movimento vêm do beUI (MIT, ver docs/NOTICE-beui.md): painel que
 * desce 8px e aparece em 180ms, realce que desliza entre as linhas em 150ms,
 * cabeçalho com ícone de busca e rodapé com as teclas. O realce é uma única
 * peça posicionada por medida, não uma `layoutId` do motion — o app não carrega
 * o motion e o efeito é o mesmo tween de 150ms, de graça no bundle.
 */
export function PaletaDeComandos({
  aberta,
  comandos,
  aoFechar,
  rotulo = texto("casca.paleta"),
}: PaletaDeComandosProps) {
  const [busca, setBusca] = useState("");
  const [indice, setIndice] = useState(0);
  /**
   * Espelho do índice em ref. O teclado pode mandar duas teclas no mesmo
   * quadro (seta e Enter): o estado ainda não re-renderizou e o Enter leria o
   * índice antigo. Quem escolhe lê o ref, que já está no lugar certo.
   */
  const indiceAtual = useRef(0);
  const [visivel, setVisivel] = useState(aberta);
  const [saindo, setSaindo] = useState(false);
  const [realce, setRealce] = useState<{ topo: number; altura: number } | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const deOndeVim = useRef<HTMLElement | null>(null);
  const linhas = useRef(new Map<string, HTMLElement>());
  const jaMediu = useRef(false);

  const filtrados = useMemo(() => filtrarComandos(comandos, busca), [comandos, busca]);
  const atual = filtrados[indice];

  const destacar = (proximo: number) => {
    indiceAtual.current = proximo;
    setIndice(proximo);
  };

  /**
   * Os grupos na ordem em que os comandos aparecem, como o beUI desenha: um
   * rótulo pequeno e as linhas embaixo dele. O índice do realce continua sendo
   * o da lista achatada, que é o que o teclado percorre.
   */
  const grupos = useMemo(() => {
    const mapa = new Map<string, Comando[]>();
    for (const comando of filtrados) {
      const itens = mapa.get(comando.grupo) ?? [];
      itens.push(comando);
      mapa.set(comando.grupo, itens);
    }
    return Array.from(mapa.entries());
  }, [filtrados]);

  useEffect(() => {
    if (!aberta) return;

    deOndeVim.current = document.activeElement as HTMLElement | null;
    setBusca("");
    destacar(0);
    jaMediu.current = false;

    return () => {
      // Devolve o foco para quem abriu a paleta.
      deOndeVim.current?.focus?.();
    };
  }, [aberta]);

  // Monta na hora e sai em 140ms: sem isso o painel sumiria de um quadro para o
  // outro e o fechamento perderia o espelho da abertura.
  useEffect(() => {
    if (aberta) {
      setVisivel(true);
      setSaindo(false);
      return;
    }
    if (!visivel) return;

    setSaindo(true);
    const relogio = setTimeout(() => {
      setVisivel(false);
      setSaindo(false);
    }, SAIDA_MS);
    return () => clearTimeout(relogio);
  }, [aberta, visivel]);

  // O campo só existe depois que o painel monta; focar aqui, e não no efeito
  // que zera a busca, garante que o cursor caia no lugar certo já no primeiro
  // quadro aberto.
  useLayoutEffect(() => {
    if (!aberta || !visivel) return;
    campo.current?.focus();
  }, [aberta, visivel]);

  useEffect(() => {
    destacar(0);
  }, [busca]);

  // A peça do realce mede a linha destacada. Ao trocar a busca ela salta sem
  // transição (a lista acabou de mudar por baixo); nas setas, desliza.
  useEffect(() => {
    if (!visivel) return;
    const elemento = atual ? linhas.current.get(atual.id) : undefined;
    if (!elemento) {
      setRealce(null);
      return;
    }
    setRealce({ topo: elemento.offsetTop, altura: elemento.offsetHeight });
    // jsdom não implementa scrollIntoView; o realce não depende dele.
    elemento.scrollIntoView?.({ block: "nearest" });
    jaMediu.current = true;
  }, [atual, visivel, busca]);

  if (!visivel) return null;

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
        destacar(indiceAtual.current >= ultimo ? 0 : indiceAtual.current + 1);
        break;
      case "ArrowUp":
        evento.preventDefault();
        destacar(indiceAtual.current <= 0 ? ultimo : indiceAtual.current - 1);
        break;
      case "Home":
        evento.preventDefault();
        destacar(0);
        break;
      case "End":
        evento.preventDefault();
        destacar(Math.max(ultimo, 0));
        break;
      case "Enter":
        evento.preventDefault();
        executar(filtrados[indiceAtual.current]);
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
    <div className={`paleta-fundo${saindo ? " paleta-fundo-saindo" : ""}`} onMouseDown={aoFechar}>
      <div
        className={`paleta${saindo ? " paleta-saindo" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={rotulo}
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <div className="paleta-topo">
          <Search aria-hidden="true" className="paleta-icone" />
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
        </div>

        {filtrados.length === 0 ? (
          <div className="paleta-vazio">
            <span aria-hidden="true" className="paleta-vazio-icone">
              <Search className="paleta-icone" />
            </span>
            <p>{texto("casca.paleta.vazio")}</p>
          </div>
        ) : (
          <div
            id="paleta-lista"
            className="paleta-lista"
            role="listbox"
            aria-label={texto("casca.paleta")}
          >
            <div className="paleta-lista-interior">
              {realce ? (
                <span
                  aria-hidden="true"
                  className={`paleta-realce${jaMediu.current ? "" : " paleta-realce-sem-transicao"}`}
                  style={{ transform: `translateY(${realce.topo}px)`, height: realce.altura }}
                />
              ) : null}

              {grupos.map(([grupo, itens], posicao) => (
                <div
                  key={grupo}
                  className="paleta-grupo-bloco"
                  role="group"
                  aria-labelledby={`paleta-grupo-${posicao}`}
                >
                  <span id={`paleta-grupo-${posicao}`} aria-hidden="true" className="paleta-grupo">
                    {grupo}
                  </span>
                  {itens.map((comando) => {
                    const i = filtrados.indexOf(comando);
                    return (
                      <div
                        key={comando.id}
                        ref={(elemento) => {
                          if (elemento) linhas.current.set(comando.id, elemento);
                          else linhas.current.delete(comando.id);
                        }}
                        id={`paleta-comando-${comando.id}`}
                        role="option"
                        aria-selected={i === indice}
                        aria-setsize={filtrados.length}
                        aria-posinset={i + 1}
                        className={`paleta-item${i === indice ? " paleta-item-ativo" : ""}`}
                        onMouseEnter={() => destacar(i)}
                        onMouseDown={(evento) => {
                          evento.preventDefault();
                          executar(comando);
                        }}
                      >
                        <span className="paleta-titulo">{comando.titulo}</span>
                        {comando.atalho ? (
                          <kbd className="paleta-atalho">{comando.atalho}</kbd>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="paleta-rodape" aria-hidden="true">
          <span className="paleta-dica">
            <kbd className="paleta-tecla">↑</kbd>
            <kbd className="paleta-tecla">↓</kbd>
            {texto("casca.paleta.mover")}
          </span>
          <span className="paleta-dica">
            <kbd className="paleta-tecla">↵</kbd>
            {texto("casca.paleta.escolher")}
          </span>
          <span className="paleta-dica paleta-dica-fim">
            <kbd className="paleta-tecla">{texto("casca.paleta.teclaEsc")}</kbd>
            {texto("casca.paleta.fechar")}
          </span>
        </div>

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
