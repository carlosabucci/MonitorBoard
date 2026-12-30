import { BarraProgresso } from "../BarraProgresso";

export type ItemComBarra = { nome: string; pct: number; legenda?: string; cor?: string; /** Número exibido à direita, quando ele não é o da barra (12 votos, barra em 100%). */ valor?: string };

export type ListaComBarraProps = {
  itens: ItemComBarra[];
  /**
   * `carga` é a lista da lateral direita (nome 13, bloco mais junto);
   * `projetos` é a da coluna do meio (nome 12, bloco mais espaçado).
   */
  variante?: "carga" | "projetos";
  /**
   * O que vem depois do número. O padrão é `%`, porque a peça nasceu nas listas
   * de carga; nas listas que mostram contagem ("Mais votados", com 12 votos)
   * o sufixo é vazio.
   */
  sufixo?: string;
};

/**
 * Lista nome + percentual + barra + legenda. As duas listas do painel são a
 * mesma peça com duas medidas diferentes, então a diferença vive na variante e
 * não em dois blocos de estilo copiados.
 */
export function ListaComBarra({ itens, variante = "carga", sufixo = "%" }: ListaComBarraProps) {
  const carga = variante === "carga";
  const bloco = {
    display: "flex", flexDirection: "column" as const,
    gap: 13,
    marginTop: carga ? 10 : 15,
  };
  return (
    <div className="mb-stagger" style={bloco}>
      {itens.map((i) => (
        <div key={i.nome}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: carga ? 13.5 : 12.5, lineHeight: 1.45, color: carga ? "var(--p-carga-nome, #1f1f23)" : "var(--p-texto, #1d1d1f)", fontWeight: carga ? 500 : undefined }}>
            <span style={carga ? undefined : { fontSize: 13.5, fontWeight: 500, lineHeight: 1.45 }}>{i.nome}</span>
            <span style={{ color: carga ? "var(--p-carga-sub, #6e6e75)" : "var(--p-suave, #6e6e73)", fontWeight: 400, fontSize: carga ? 12.5 : undefined }}>{i.valor ?? `${i.pct}${sufixo}`}</span>
          </div>
          <BarraProgresso pct={i.pct} mt={6} cor={i.cor} />
          {i.legenda !== undefined && (
            <div style={{ fontSize: 12.5, lineHeight: 1.45, color: carga ? "var(--p-carga-sub, #6e6e75)" : "var(--p-fraco, #9a9aa0)", marginTop: 5 }}>
              {i.legenda}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
