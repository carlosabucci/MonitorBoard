import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import "./table.css";

type Alinhamento = "esquerda" | "centro" | "direita";

export type Coluna<T> = {
  chave: string;
  titulo: string;
  render: (linha: T) => ReactNode;
  /** Passar `comparar` é o que torna a coluna ordenável. */
  comparar?: (a: T, b: T) => number;
  largura?: number | string;
  alinhar?: Alinhamento;
  /**
   * `acoes` marca a coluna do menu de cada linha (o ⋯). Ela recebe largura
   * própria (44px, o botão mais o respiro) e não corta o conteúdo: a largura
   * que a tela passava (30, 36) era menor que o botão, então o ícone saía
   * cortado e a célula ainda desenhava reticências ao lado dele.
   */
  tipo?: "acoes";
};

/** Largura da coluna de ações: 28 do IconButton + 8 de respiro de cada lado. */
export const LARGURA_ACOES = 44;

export type Ordenacao = { chave: string; direcao: "asc" | "desc" };

export type TableProps<T> = {
  colunas: Coluna<T>[];
  linhas: T[];
  /** Identidade estável da linha: é o que a seleção guarda. */
  chave: (linha: T) => string;
  /** Nome da tabela para leitor de tela. */
  rotulo: string;
  selecionavel?: boolean;
  /** Controlado de fora; sem isso a seleção vive dentro da tabela. */
  selecionadas?: string[];
  aoSelecionar?: (ids: string[]) => void;
  ordenacaoInicial?: Ordenacao | null;
  carregando?: boolean;
  /** O que aparece quando não há linha. */
  vazio?: ReactNode;
  /** Acima deste número de linhas só as visíveis são montadas. */
  limiteVirtualizacao?: number;
  /** Altura da área de rolagem quando a tabela virtualiza. */
  alturaRolagem?: number;
  /**
   * Densidade da linha: `normal` 40px (o do mockup) ou `compacta` 32px, para
   * lista longa que cabe numa tela só. `alturaLinha` vence a densidade quando
   * as duas vêm — é o caso da célula de duas linhas, que precisa de mais espaço.
   */
  densidade?: "normal" | "compacta";
  /** Altura da linha. 40px serve para uma linha de texto; célula de duas linhas pede mais. */
  alturaLinha?: number;
  /**
   * Cabeçalho grudado no topo enquanto a tabela rola. Liga a área de rolagem
   * (`alturaRolagem`), porque cabeçalho fixo sem rolagem não tem o que fixar.
   */
  stickyHeader?: boolean;
  /**
   * Torna a linha um alvo de abertura: clique, Enter e Espaço chamam com a
   * linha. O foco entra na ordem do Tab e aparece no anel do kit.
   */
  aoAbrirLinha?: (linha: T) => void;
  /**
   * Esconde o cabeçalho na tela sem tirá-lo do leitor de tela. A referência usa
   * lista simples em cartões como "Concluídas por área", onde a coluna não
   * precisa de rótulo visível.
   */
  semCabecalho?: boolean;
  /**
   * Largura mínima da tabela. Abaixo dela o conteúdo rola na horizontal em vez
   * de cortar nome e selo com reticências — o que acontece em janela estreita.
   */
  larguraMinima?: number;
};

const FOLGA = 4;

/**
 * Tabela do design aprovado: linha de 40px, cabeçalho 13/600 em cinza, hover
 * por linha, seleção com checkbox de 16px e ordenação por coluna.
 *
 * A partir de `limiteVirtualizacao` linhas (60 por padrão) só as visíveis são
 * montadas. Não é otimização de vaidade: a tela de tarefas abre com centenas de
 * linhas, e montar todas custa ~1s de bloqueio no primeiro paint.
 *
 * Ordenar é controlado pela própria tabela, mas quem quiser ordenar no servidor
 * passa `ordenacaoInicial` e escuta o clique pelo `comparar` — a comparação é
 * sua, então a ordem nunca diverge da que o servidor devolveu.
 */
export function Table<T>({
  colunas,
  linhas,
  chave,
  rotulo,
  selecionavel = false,
  selecionadas,
  aoSelecionar,
  ordenacaoInicial = null,
  carregando = false,
  vazio,
  limiteVirtualizacao = 60,
  alturaRolagem = 440,
  densidade = "normal",
  alturaLinha,
  stickyHeader = false,
  aoAbrirLinha,
  semCabecalho = false,
  larguraMinima,
}: TableProps<T>) {
  const [ordenacao, setOrdenacao] = useState<Ordenacao | null>(ordenacaoInicial);
  const [selecaoInterna, setSelecaoInterna] = useState<string[]>([]);
  const [scrollTop, setScrollTop] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  const alturaDaLinha = alturaLinha ?? (densidade === "compacta" ? 32 : 40);
  const selecao = selecionadas ?? selecaoInterna;
  const selecionadasSet = useMemo(() => new Set(selecao), [selecao]);

  const ordenadas = useMemo(() => {
    if (!ordenacao) return linhas;
    const coluna = colunas.find((c) => c.chave === ordenacao.chave);
    if (!coluna?.comparar) return linhas;
    const sinal = ordenacao.direcao === "asc" ? 1 : -1;
    return [...linhas].sort((a, b) => coluna.comparar!(a, b) * sinal);
  }, [linhas, colunas, ordenacao]);

  const total = ordenadas.length;
  const virtualizar = total >= limiteVirtualizacao;
  const inicio = virtualizar ? Math.max(0, Math.floor(scrollTop / alturaDaLinha) - FOLGA) : 0;
  const fim = virtualizar
    ? Math.min(total, inicio + Math.ceil(alturaRolagem / alturaDaLinha) + FOLGA * 2)
    : total;
  const visiveis = ordenadas.slice(inicio, fim);

  function alternarOrdenacao(coluna: Coluna<T>) {
    if (!coluna.comparar) return;
    setOrdenacao((atual) =>
      atual?.chave !== coluna.chave
        ? { chave: coluna.chave, direcao: "asc" }
        : { chave: coluna.chave, direcao: atual.direcao === "asc" ? "desc" : "asc" },
    );
  }

  function alternarLinha(id: string) {
    const proxima = selecionadasSet.has(id) ? selecao.filter((s) => s !== id) : [...selecao, id];
    if (!selecionadas) setSelecaoInterna(proxima);
    aoSelecionar?.(proxima);
  }

  function alternarTodas() {
    const visiveisIds = visiveis.map(chave);
    const todasMarcadas = visiveisIds.length > 0 && visiveisIds.every((id) => selecionadasSet.has(id));
    const proxima = todasMarcadas
      ? selecao.filter((id) => !visiveisIds.includes(id))
      : [...new Set([...selecao, ...visiveisIds])];
    if (!selecionadas) setSelecaoInterna(proxima);
    aoSelecionar?.(proxima);
  }

  const marcadasVisiveis = visiveis.filter((l) => selecionadasSet.has(chave(l))).length;
  const todasMarcadas = visiveis.length > 0 && marcadasVisiveis === visiveis.length;
  const algumasMarcadas = marcadasVisiveis > 0 && !todasMarcadas;

  /** Coluna numérica: alinhada à direita e com algarismo de largura fixa. */
  const ehNumero = (coluna: Coluna<T>) => coluna.alinhar === "direita";

  const classeColuna = (coluna: Coluna<T>) =>
    [
      "mb-table__celula",
      ehNumero(coluna) ? "mb-table__celula--numero" : "",
      coluna.tipo === "acoes" ? "mb-table__celula--acoes" : "",
    ]
      .filter(Boolean)
      .join(" ");

  /**
   * Largura mínima da tabela: a soma do que cada coluna pede.
   *
   * Com `table-layout: fixed` a tabela encolhe junto com a janela e as colunas
   * comprimem até cortar o texto — em 1280x720 "Ana Ribeiro" virava "Ana
   * Ribei…" e o selo do time cortava "Engenharia". Abaixo da soma das larguras
   * a tabela mantém o tamanho e a área de rolagem rola na horizontal: perder a
   * coluna é pior que rolar para vê-la.
   *
   * Coluna em porcentagem não declara largura em px, então entra com um piso
   * (110px), que é o que cabe um nome com avatar ou um selo de duas palavras.
   */
  const PISO_COLUNA = 110;
  const larguraPedida = colunas.reduce(
    (total, coluna) => total + (typeof coluna.largura === "number" ? coluna.largura : PISO_COLUNA),
    selecionavel ? 52 : 0,
  );

  const estiloColuna = (coluna: Coluna<T>): CSSProperties =>
    coluna.tipo === "acoes"
      ? { width: LARGURA_ACOES, textAlign: "center" }
      : {
          width: coluna.largura,
          textAlign: coluna.alinhar === "direita" ? "right" : coluna.alinhar === "centro" ? "center" : "left",
        };

  return (
    <div
      className={["mb-table", carregando ? "mb-table--carregando" : "", stickyHeader ? "mb-table--grudado" : ""]
        .filter(Boolean)
        .join(" ")}
      style={{ "--mb-row-h": `${alturaDaLinha}px` } as CSSProperties}
    >
      <div
        ref={scroller}
        className="mb-table__scroller"
        style={virtualizar || stickyHeader ? { maxHeight: alturaRolagem, overflowY: "auto" } : undefined}
        onScroll={(e) => virtualizar && setScrollTop(e.currentTarget.scrollTop)}
      >
        <table
          className="mb-table__tabela"
          aria-busy={carregando || undefined}
          style={{ minWidth: Math.max(larguraMinima ?? 0, larguraPedida) }}
        >
          {/* `caption` em vez de `aria-label`: é o nome da tabela no padrão do
              HTML, o leitor de tela anuncia ao entrar nela e a marcação diz de
              que tabela se trata sem depender de atributo ARIA. Fica oculto na
              tela para não mudar o desenho do mockup. */}
          {rotulo ? <caption className="mb-oculto">{rotulo}</caption> : null}
          <thead className={semCabecalho ? "mb-oculto" : undefined}>
            <tr>
              {selecionavel ? (
                <th className="mb-table__th mb-table__th--check" scope="col">
                  <label className="mb-table__check">
                    <input
                      type="checkbox"
                      className="mb-table__check-input"
                      aria-label="Selecionar todas as linhas"
                      checked={todasMarcadas}
                      ref={(el) => {
                        if (el) el.indeterminate = algumasMarcadas;
                      }}
                      onChange={alternarTodas}
                    />
                    <span className="mb-table__check-marca" aria-hidden="true" />
                  </label>
                </th>
              ) : null}
              {colunas.map((coluna) => {
                const ativa = ordenacao?.chave === coluna.chave;
                return (
                  <th
                    key={coluna.chave}
                    className={`mb-table__th ${classeColuna(coluna)}`}
                    scope="col"
                    style={estiloColuna(coluna)}
                    aria-sort={ativa ? (ordenacao!.direcao === "asc" ? "ascending" : "descending") : undefined}
                  >
                    {coluna.comparar ? (
                      <button
                        type="button"
                        className="mb-table__ordenar"
                        onClick={() => alternarOrdenacao(coluna)}
                      >
                        {coluna.titulo}
                        <span className={["mb-table__seta", ativa ? "mb-table__seta--ativa" : ""].filter(Boolean).join(" ")} aria-hidden="true">
                          {ativa && ordenacao!.direcao === "desc" ? "▾" : "▴"}
                        </span>
                      </button>
                    ) : (
                      coluna.titulo
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="mb-stagger">
            {carregando ? (
              Array.from({ length: 6 }, (_, i) => (
                <tr key={`skeleton-${i}`} className="mb-table__tr">
                  {selecionavel ? <td className="mb-table__td mb-table__td--check" /> : null}
                  {colunas.map((coluna, j) => (
                    <td key={coluna.chave} className="mb-table__td" style={estiloColuna(coluna)}>
                      <span
                        className="mb-table__skeleton"
                        style={{ width: `${[70, 46, 30, 24, 38][j % 5]}%` }}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : total === 0 ? (
              <tr className="mb-table__tr">
                <td className="mb-table__td mb-table__vazio" colSpan={colunas.length + (selecionavel ? 1 : 0)}>
                  {vazio ?? "Nada por aqui ainda."}
                </td>
              </tr>
            ) : (
              <>
                {virtualizar && inicio > 0 ? (
                  <tr aria-hidden="true" style={{ height: inicio * alturaDaLinha }}>
                    <td colSpan={colunas.length + (selecionavel ? 1 : 0)} style={{ padding: 0, border: 0 }} />
                  </tr>
                ) : null}

                {visiveis.map((linha) => {
                  const id = chave(linha);
                  const marcada = selecionadasSet.has(id);
                  return (
                    <tr
                      key={id}
                      className={["mb-table__tr", marcada ? "mb-table__tr--marcada" : "", aoAbrirLinha ? "mb-table__tr--clicavel" : ""]
                        .filter(Boolean)
                        .join(" ")}
                      {...(aoAbrirLinha
                        ? {
                            tabIndex: 0,
                            onClick: () => aoAbrirLinha(linha),
                            onKeyDown: (evento: ReactKeyboardEvent<HTMLTableRowElement>) => {
                              if (evento.key !== "Enter" && evento.key !== " ") return;
                              evento.preventDefault();
                              aoAbrirLinha(linha);
                            },
                          }
                        : {})}
                    >
                      {selecionavel ? (
                        <td className="mb-table__td mb-table__td--check">
                          <label className="mb-table__check">
                            <input
                              type="checkbox"
                              className="mb-table__check-input"
                              aria-label={`Selecionar linha ${id}`}
                              checked={marcada}
                              onChange={() => alternarLinha(id)}
                            />
                            <span className="mb-table__check-marca" aria-hidden="true" />
                          </label>
                        </td>
                      ) : null}
                      {colunas.map((coluna) => (
                        <td key={coluna.chave} className={`mb-table__td ${classeColuna(coluna)}`} style={estiloColuna(coluna)}>
                          {coluna.render(linha)}
                        </td>
                      ))}
                    </tr>
                  );
                })}

                {virtualizar && fim < total ? (
                  <tr aria-hidden="true" style={{ height: (total - fim) * alturaDaLinha }}>
                    <td colSpan={colunas.length + (selecionavel ? 1 : 0)} style={{ padding: 0, border: 0 }} />
                  </tr>
                ) : null}
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
