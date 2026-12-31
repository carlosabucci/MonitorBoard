import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";

/**
 * Cartões do design aprovado, como primitivo do kit.
 *
 * Antes isto vivia numa cópia dentro do app (`features/painel/cartoes.tsx`), e
 * cada tela nova repetia o markup. Aqui é o único lugar: a Visão geral, os
 * Relatórios, a Contratação e o que vier depois usam o mesmo componente.
 *
 * Os tokens do app (`--p-*`) vêm primeiro, com o token do kit como reserva: é o
 * que mantém a Visão geral aprovada pixel a pixel e, ao mesmo tempo, deixa o
 * cartão funcionar fora do app (catálogo do kit, teste isolado).
 */

/**
 * Corpo do título do cartão de número. Desceu de 18.6 para no máximo 15.5 para
 * o título mais longo do produto ("Tempo médio de fechamento") caber em uma
 * linha na largura de quatro cartões; o `clamp` encolhe um pouco mais quando a
 * janela é estreita, em vez de cortar o texto. Vale para todas as telas, Visão
 * geral incluída.
 */
export const TITULO_CARTAO = "14px";

const T = {
  texto: "var(--p-texto, var(--mb-text))",
  linha: "var(--p-linha, var(--mb-border))",
  verde: "var(--p-verde, var(--mb-accent))",
  suave: "var(--p-suave, var(--mb-text-2))",
  fraco: "var(--p-fraco, var(--mb-text-3))",
  pontilhado: "var(--p-pontilhado, var(--mb-border-strong))",
};

/**
 * Recuo interno do cartão de número. É o mesmo valor que afasta a faísca das
 * bordas: a margem do gráfico e o respiro do texto saem daqui, para um não
 * ficar diferente do outro quando o cartão mudar.
 */
const RECUO_CARTAO = { x: 18, y: 15 } as const;

export const cartaoPainel: CSSProperties = {
  background: "var(--p-painel, var(--mb-surface))",
  border: `1px solid ${T.linha}`,
  borderRadius: 20,
  padding: "18px 18px",
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
};

export type CartaoPainelProps = {
  titulo?: ReactNode;
  subtitulo?: ReactNode;
  acoes?: ReactNode;
  children?: ReactNode;
  style?: CSSProperties;
  /**
   * Nível do título na hierarquia da tela. Padrão 2: a tela tem um `h1` no
   * cabeçalho e cada cartão abre uma seção. Cartão dentro de cartão passa 3 —
   * sem isso, todo título sai em `h2` e quem navega por título ouve a mesma
   * profundidade em seções aninhadas.
   */
  nivel?: 2 | 3;
};

/** Superfície de painel: título, subtítulo, ações no canto e o conteúdo. */
export function CartaoPainel({ titulo, subtitulo, acoes, children, style, nivel = 2 }: CartaoPainelProps) {
  const Titulo = nivel === 3 ? "h3" : "h2";
  return (
    <div style={{ ...cartaoPainel, ...style }}>
      {(titulo || acoes) && (
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            {titulo ? (
              /* Título de seção é `h2` de verdade: a tela tem um `h1` no
                 cabeçalho e cada cartão abre uma seção abaixo dele, então o
                 leitor de tela navega por título em vez de ouvir tudo como
                 texto solto (#171). O desenho é o mesmo: as medidas são as do
                 mockup, inline. */
              <Titulo style={{ margin: 0, fontSize: 15, fontWeight: 600, color: T.texto, letterSpacing: "-0.01em" }}>{titulo}</Titulo>
            ) : null}
            {subtitulo ? <div style={{ fontSize: 12, color: T.suave, marginTop: 3 }}>{subtitulo}</div> : null}
          </div>
          {acoes ? <div style={{ display: "flex", alignItems: "center", gap: 6 }}>{acoes}</div> : null}
        </div>
      )}
      {children}
    </div>
  );
}

/** Sparkline a partir de números reais. Sem série, não desenha nada. */
export function FaiscaSerie({ valores, cor = T.verde }: { valores: number[]; cor?: string }) {
  if (valores.length < 2) return null;
  const largura = 92;
  const altura = 26;
  const max = Math.max(...valores, 1);
  const min = Math.min(...valores, 0);
  const faixa = max - min || 1;
  const pontos = valores.map((v, i) => {
    const x = (i / (valores.length - 1)) * largura;
    const y = altura - ((v - min) / faixa) * altura;
    return [x, y] as const;
  });
  const caminho = pontos.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

  return (
    <svg
      width="64"
      height="27"
      viewBox={`0 0 ${largura} ${altura}`}
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      style={{ flex: "0 0 auto", position: "relative", top: 13 }}
    >
      <path d={caminho} stroke={cor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * Formas decorativas da Visão geral aprovada. São as mesmas curvas do mockup,
 * mantidas aqui para o cartão da Visão geral continuar idêntico; série de dado
 * real usa `serie`, não a forma.
 */
export const FAISCAS = {
  // Os quatro traços são os do mockup, copiados do path de cada `.spark`
  // (viewBox 0 0 64 24, traço de 1,8). Não são curvas geradas: são desenhos.
  abertas:
    "M1.0 21.6 C5.4 21.6 5.4 15.2 9.9 15.2 C14.3 15.2 14.3 18.4 18.7 18.4 C23.1 18.4 23.1 12.0 27.6 12.0 C32.0 12.0 32.0 15.2 36.4 15.2 C40.9 15.2 40.9 5.6 45.3 5.6 C49.7 5.6 49.7 8.8 54.1 8.8 C58.6 8.8 58.6 2.4 63.0 2.4",
  concluidas:
    "M1.0 21.6 C5.4 21.6 5.4 16.1 9.9 16.1 C14.3 16.1 14.3 18.9 18.7 18.9 C23.1 18.9 23.1 10.6 27.6 10.6 C32.0 10.6 32.0 13.4 36.4 13.4 C40.9 13.4 40.9 5.1 45.3 5.1 C49.7 5.1 49.7 7.9 54.1 7.9 C58.6 7.9 58.6 2.4 63.0 2.4",
  projetos:
    "M1.0 21.6 C5.4 21.6 5.4 21.6 9.9 21.6 C14.3 21.6 14.3 12.0 18.7 12.0 C23.1 12.0 23.1 12.0 27.6 12.0 C32.0 12.0 32.0 12.0 36.4 12.0 C40.9 12.0 40.9 2.4 45.3 2.4 C49.7 2.4 49.7 2.4 54.1 2.4 C58.6 2.4 58.6 2.4 63.0 2.4",
  horas:
    "M1.0 17.8 C5.4 17.8 5.4 21.6 9.9 21.6 C14.3 21.6 14.3 13.9 18.7 13.9 C23.1 13.9 23.1 17.8 27.6 17.8 C32.0 17.8 32.0 10.1 36.4 10.1 C40.9 10.1 40.9 13.9 45.3 13.9 C49.7 13.9 49.7 6.2 54.1 6.2 C58.6 6.2 58.6 2.4 63.0 2.4",
  // Os três traços apagados dos cartões de Tarefas, copiados de
  // `docs/design/mockups/tasks.html` (o quarto cartão, "Concluídas na semana",
  // usa `concluidas`, que é o mesmo path do mockup).
  tarefasAFazer:
    "M1.0 21.6 C5.4 21.6 5.4 12.0 9.9 12.0 C14.3 12.0 14.3 21.6 18.7 21.6 C23.1 21.6 23.1 2.4 27.6 2.4 C32.0 2.4 32.0 12.0 36.4 12.0 C40.9 12.0 40.9 12.0 45.3 12.0 C49.7 12.0 49.7 2.4 54.1 2.4 C58.6 2.4 58.6 2.4 63.0 2.4",
  tarefasEmAndamento:
    "M1.0 21.6 C5.4 21.6 5.4 12.0 9.9 12.0 C14.3 12.0 14.3 12.0 18.7 12.0 C23.1 12.0 23.1 2.4 27.6 2.4 C32.0 2.4 32.0 2.4 36.4 2.4 C40.9 2.4 40.9 12.0 45.3 12.0 C49.7 12.0 49.7 2.4 54.1 2.4 C58.6 2.4 58.6 2.4 63.0 2.4",
  tarefasEmRevisao:
    "M1.0 21.6 C5.4 21.6 5.4 12.0 9.9 12.0 C14.3 12.0 14.3 12.0 18.7 12.0 C23.1 12.0 23.1 2.4 27.6 2.4 C32.0 2.4 32.0 12.0 36.4 12.0 C40.9 12.0 40.9 2.4 45.3 2.4 C49.7 2.4 49.7 2.4 54.1 2.4 C58.6 2.4 58.6 2.4 63.0 2.4",
  // Os quatro traços do Feedback, copiados de `docs/design/mockups/feedback.html`.
  "feedback-abertos":
    "M1.0 2.4 C6.2 2.4 6.2 12.0 11.3 12.0 C16.5 12.0 16.5 12.0 21.7 12.0 C26.8 12.0 26.8 21.6 32.0 21.6 C37.2 21.6 37.2 21.6 42.3 21.6 C47.5 21.6 47.5 21.6 52.7 21.6 C57.8 21.6 57.8 21.6 63.0 21.6",
  "feedback-resolvidos":
    "M1.0 21.6 C6.2 21.6 6.2 17.8 11.3 17.8 C16.5 17.8 16.5 13.9 21.7 13.9 C26.8 13.9 26.8 10.1 32.0 10.1 C37.2 10.1 37.2 6.2 42.3 6.2 C47.5 6.2 47.5 6.2 52.7 6.2 C57.8 6.2 57.8 2.4 63.0 2.4",
  "feedback-resposta":
    "M1.0 2.4 C6.2 2.4 6.2 7.2 11.3 7.2 C16.5 7.2 16.5 12.0 21.7 12.0 C26.8 12.0 26.8 16.8 32.0 16.8 C37.2 16.8 37.2 19.2 42.3 19.2 C47.5 19.2 47.5 21.6 52.7 21.6 C57.8 21.6 57.8 21.6 63.0 21.6",
  "feedback-votos":
    "M1.0 21.6 C6.2 21.6 6.2 17.2 11.3 17.2 C16.5 17.2 16.5 15.0 21.7 15.0 C26.8 15.0 26.8 12.0 32.0 12.0 C37.2 12.0 37.2 8.3 42.3 8.3 C47.5 8.3 47.5 5.4 52.7 5.4 C57.8 5.4 57.8 2.4 63.0 2.4",
  // Os três traços da Gestão, copiados de `docs/design/mockups/gestao.html`
  // (mesmo viewBox, mesmo traço). São desenhos da tela, não curvas geradas.
  equipe:
    "M1.0 21.6 C6.2 21.6 6.2 16.8 11.3 16.8 C16.5 16.8 16.5 16.8 21.7 16.8 C26.8 16.8 26.8 12.0 32.0 12.0 C37.2 12.0 37.2 7.2 42.3 7.2 C47.5 7.2 47.5 7.2 52.7 7.2 C57.8 7.2 57.8 2.4 63.0 2.4",
  reta:
    "M1.0 21.6 C6.2 21.6 6.2 21.6 11.3 21.6 C16.5 21.6 16.5 21.6 21.7 21.6 C26.8 21.6 26.8 21.6 32.0 21.6 C37.2 21.6 37.2 21.6 42.3 21.6 C47.5 21.6 47.5 21.6 52.7 21.6 C57.8 21.6 57.8 21.6 63.0 21.6",
  degrau:
    "M1.0 21.6 C6.2 21.6 6.2 21.6 11.3 21.6 C16.5 21.6 16.5 2.4 21.7 2.4 C26.8 2.4 26.8 2.4 32.0 2.4 C37.2 2.4 37.2 2.4 42.3 2.4 C47.5 2.4 47.5 2.4 52.7 2.4 C57.8 2.4 57.8 2.4 63.0 2.4",
} as const;

/** Faísca decorativa (sem dado): o traço do mockup, no mesmo viewBox. */
const FAISCAS_APAGADAS: Array<keyof typeof FAISCAS> = [
  "projetos",
  "horas",
  "reta",
  "degrau",
  "feedback-abertos",
  "tarefasAFazer",
  "tarefasEmAndamento",
  "tarefasEmRevisao",
];

export function FaiscaForma({ forma, cor = "var(--p-faisca, #8a8a8a)" }: { forma: keyof typeof FAISCAS; cor?: string }) {
  return (
    <svg
      width={62}
      height={26}
      viewBox="0 0 64 24"
      fill="none"
      aria-hidden="true"
      // Sem `top`: o deslocamento que existia aqui empurrava a faísca 13px para
      // baixo dentro da própria caixa, e era isso que a deixava colada no rodapé
      // do cartão. A posição dela vem do recuo do cartão, não de um empurrão.
      style={{ flex: "0 0 auto", opacity: FAISCAS_APAGADAS.includes(forma) ? 0.55 : 0.85 }}
    >
      <path d={FAISCAS[forma]} stroke={cor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Número que conta ao entrar em cena (#52).
 *
 * Só conta número inteiro escrito como string: valor formatado ("R$ 1.2k",
 * "—", "12%") entra como está, porque animar texto formatado mentiria sobre o
 * formato no meio da contagem.
 *
 * A contagem começa quando o cartão aparece na tela, não na montagem: numa
 * lista de cartões, os de baixo não gastam quadro à toa. Onde não dá para
 * animar (teste sem `IntersectionObserver`, navegador antigo) ou onde o usuário
 * pediu menos movimento, o valor final entra direto — nunca um zero parado.
 */
function useContagemAoEntrar(valor: ReactNode, alvo: RefObject<HTMLDivElement | null>): ReactNode {
  const texto = typeof valor === "string" ? valor : null;

  useEffect(() => {
    const elemento = alvo.current;
    if (!elemento) return;
    // O valor final entra sempre, mesmo quando a contagem não roda: onde não dá
    // para animar, o cartão mostra o número, nunca um vazio.
    if (texto !== null) elemento.textContent = texto;
    if (texto === null || !/^\d{1,7}$/.test(texto)) return;
    if (typeof IntersectionObserver === "undefined" || typeof requestAnimationFrame === "undefined") return;
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fim = Number(texto);
    if (fim <= 0) return;

    let quadro = 0;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((entrada) => entrada.isIntersecting)) return;
        observador.disconnect();
        const inicio = performance.now();
        elemento.textContent = "0";
        // Escreve no nó, não em estado: um `setState` por quadro re-renderizava
        // o cartão inteiro 60 vezes por segundo em cada KPI da tela.
        const passo = (agora: number) => {
          const parte = Math.min(1, (agora - inicio) / 600);
          elemento.textContent = parte < 1 ? String(Math.round(fim * parte)) : texto;
          if (parte < 1) quadro = requestAnimationFrame(passo);
        };
        quadro = requestAnimationFrame(passo);
      },
      { threshold: 0.4 },
    );
    observador.observe(elemento);

    return () => {
      observador.disconnect();
      if (quadro) cancelAnimationFrame(quadro);
      elemento.textContent = texto;
    };
  }, [texto, alvo]);

  return texto === null ? valor : null;
}

export type CartaoNumeroProps = {
  titulo: string;
  valor: ReactNode;
  /** Legenda pequena no rodapé do cartão. Não empurra título nem valor. */
  nota?: string;
  /** Série real para a faísca. Sem série, sem faísca. */
  serie?: number[];
  /** Cor da faísca de série. Sem ela, o verde de destaque do kit. */
  corFaisca?: string;
  /** Faísca decorativa do mockup (a Visão geral usa esta). */
  forma?: keyof typeof FAISCAS;
  /**
   * Variações do mesmo cartão. `padrao` é o da Visão geral; as outras trocam o
   * que acompanha o número, sem mexer na caixa do título nem na altura.
   */
  variacao?: "padrao" | "sem-faisca" | "serie" | "delta" | "nota" | "barra" | "compacto";
  /** Variação percentual para `variacao="delta"`. */
  delta?: number;
};

/**
 * Cartão de número da Visão geral: 79px de altura, título com sublinhado
 * pontilhado, valor abaixo e a faísca à direita.
 *
 * A caixa do título tem altura fixa de duas linhas: cartão com título de uma
 * linha e cartão com título de duas linhas ficam com o valor na mesma altura.
 */
export function CartaoNumero({ titulo, valor, nota, serie, corFaisca, forma, variacao = "padrao", delta }: CartaoNumeroProps) {
  // A Visão geral aprovada usa a faísca decorativa (`forma`) e mantém o arranjo
  // original, pixel a pixel. Cartão com série de dado real usa a caixa de altura
  // fixa, que mantém o valor na mesma altura mesmo com título de duas linhas.
  // O mockup usa o mesmo cartão em toda tela: rótulo 18px/600 em cima, valor
  // 18px/400 embaixo. Vale para a faísca decorativa e para a de série.
  const arranjoAprovado = (forma !== undefined || serie !== undefined) && variacao !== "delta";
  // A Gestão usa o mesmo cartão sem altura fixa: no mockup o `.kpi` só tem
  // `padding:15px 22px`, então a caixa é do tamanho do conteúdo (~77px). A
  // Visão geral aprovada mantém os 102px, que é o que a tela de lá mostra.
  // No mockup o `.kpi` não tem altura fixa: a caixa é do tamanho do conteúdo
  // (~77px com o rótulo de 14px). A altura fixa de 102 valia para o arranjo
  // antigo; na Visão geral ela deixava a faísca presa no rodapé, longe do
  // texto. Aqui o cartão volta a ser do tamanho do conteúdo, com um piso.
  const alturaDoCartao = variacao === "compacto" || arranjoAprovado ? undefined : 102;
  const caixaDoValor = useRef<HTMLDivElement | null>(null);
  const valorExibido = useContagemAoEntrar(valor, caixaDoValor);

  return (
    <div
      style={{
        ...cartaoPainel,
        padding: `${RECUO_CARTAO.y}px ${RECUO_CARTAO.x}px`,
        height: alturaDoCartao,
        minHeight: arranjoAprovado ? 77 : undefined,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        position: "relative",
      }}
    >
      <div
        style={
          arranjoAprovado
            ? {
                minWidth: 0,
                flex: 1,
                position: "relative",
                top: -2,
                // O rótulo passa **por baixo** da faísca, como na referência
                // (`.kpi .label` é `nowrap` e não reserva o canto). Reservar o
                // espaço dela era o que cortava "Concluídas no mês" em
                // reticências a 1280; a faísca é desenhada depois, por cima.
                paddingRight: 0,
              }
            : { minWidth: 0, flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }
        }
      >
        {arranjoAprovado ? (
          <div
            style={{
              width: "fit-content",
              maxWidth: "100%",
              // 14px como na referência: é o que faz "Concluídas na semana"
              // caber em uma linha ao lado da faísca, sem reservar duas. O
              // sublinhado pontilhado continua sendo 2px aceso e 3,5px apagado,
              // como no mockup.
              //
              // Rótulo em uma linha, sem corte: `nowrap` e o que não couber
              // passa por baixo da faísca, como no mockup. O `ellipsis` daqui
              // comia justamente o fim do nome do KPI a 1280.
              fontSize: 14,
              fontWeight: 600,
              lineHeight: 1.25,
              color: T.texto,
              whiteSpace: "nowrap",
              overflow: "visible",
              paddingBottom: 1,
              backgroundImage: `repeating-linear-gradient(to right, ${T.pontilhado} 0 2px, transparent 2px 5.5px)`,
              backgroundRepeat: "repeat-x",
              backgroundPosition: "0 100%",
              backgroundSize: "100% 2px",
            }}
          >
            {titulo}
          </div>
        ) : (
          <div
            style={{
              flex: "0 0 38px",
              display: "flex",
              alignItems: "center",
              // Com faísca de série, ela fica posicionada no canto (como no
              // mockup) e o rótulo pode usar a largura inteira do cartão.
              overflow: serie && serie.length > 1 ? "visible" : "hidden",
            }}
          >
            <span
              style={{
                display: "inline-block",
                maxWidth: "100%",
                // Um corpo só em todos os cartões, inclusive na Visão geral: é o
                // que faz "Tempo médio de fechamento" caber em uma linha.
                fontSize: TITULO_CARTAO,
                fontWeight: 500,
                lineHeight: "18px",
                whiteSpace: "nowrap",
                color: T.texto,
                letterSpacing: "-0.005em",
                paddingBottom: 1,
                // O sublinhado do rótulo é o mesmo do mockup nos dois arranjos:
                // 2px aceso e 3,5px apagado (`.kpi .label` no `app.css`). Com
                // `borderBottom: dotted` saíam pontos redondos de 1px, que é
                // outro desenho — e cartão sem `forma`/`serie` aparecia com a
                // linha diferente do vizinho na mesma tela.
                backgroundImage: `repeating-linear-gradient(to right, ${T.pontilhado} 0 2px, transparent 2px 5.5px)`,
                backgroundRepeat: "repeat-x",
                backgroundPosition: "0 100%",
                backgroundSize: "100% 2px",
              }}
            >
              {titulo}
            </span>
          </div>
        )}
        <div
          ref={caixaDoValor}
          style={{
            // No mockup rótulo e valor têm o mesmo corpo (18px); o rótulo é
            // 600 e o valor 400, logo abaixo.
            fontSize: arranjoAprovado ? 18 : 17,
            fontWeight: arranjoAprovado ? 400 : 500,
            lineHeight: arranjoAprovado ? 1.2 : "20px",
            color: T.texto,
            marginTop: arranjoAprovado ? 4 : 0,
          }}
        >
          {valorExibido}
        </div>
      </div>
      {variacao === "serie" && serie && serie.length > 1 ? (
        // `.kpi .spark{position:absolute;right:18px;bottom:15px}` no mockup.
        <span style={{ position: "absolute", right: RECUO_CARTAO.x, bottom: RECUO_CARTAO.y, display: "inline-flex" }}>
          <FaiscaSerie valores={serie} cor={corFaisca} />
        </span>
      ) : null}
      {(variacao === "padrao" || variacao === "compacto") && !serie && forma && !nota ? (
        // `.kpi .spark{position:absolute;right:18px;bottom:15px}` no mockup: fora do
        // fluxo, para o rótulo de 18px usar a largura inteira do cartão.
        <span style={{ position: "absolute", right: RECUO_CARTAO.x, bottom: RECUO_CARTAO.y, display: "inline-flex" }}>
          <FaiscaForma forma={forma} />
        </span>
      ) : null}
      {variacao === "delta" && typeof delta === "number" ? (
        <span
          style={{
            alignSelf: "flex-end",
            marginBottom: 18,
            fontSize: 12.5,
            fontWeight: 600,
            color: delta >= 0 ? "var(--p-verde, var(--mb-accent))" : "var(--mb-danger)",
          }}
        >
          {delta >= 0 ? "+" : ""}
          {delta}%
        </span>
      ) : null}
      {variacao === "barra" && typeof delta === "number" ? (
        <span style={{ alignSelf: "flex-end", marginBottom: 16, width: 90 }}>
          <span style={{ display: "block", height: 6, borderRadius: 999, background: "var(--p-trilho, var(--mb-surface-3))" }}>
            <span
              style={{
                display: "block",
                height: 6,
                borderRadius: 999,
                width: `${Math.max(2, Math.min(100, delta))}%`,
                background: "var(--p-verde, var(--mb-accent))",
              }}
            />
          </span>
        </span>
      ) : null}
      {/* A nota ocupa o canto da faísca: as duas no mesmo ponto é o que deixava
          "demonstração" escrita por cima do traço, ilegível. Cartão com nota
          troca a faísca decorativa pela legenda; com série de dado real, a nota
          continua no canto inferior e a série fica onde sempre esteve. */}
      {nota ? (
        <span style={{ position: "absolute", right: 18, bottom: 5, fontSize: 10.5, color: T.fraco, maxWidth: `calc(100% - ${RECUO_CARTAO.x * 2}px)`, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nota}</span>
      ) : null}
    </div>
  );
}
