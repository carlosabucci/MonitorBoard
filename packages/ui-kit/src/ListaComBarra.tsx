import { BarraProgresso } from "./BarraProgresso";

export type ItemComBarra = { nome: string; pct: number; legenda?: string; cor?: string };

export type ListaComBarraProps = {
  itens: ItemComBarra[];
  /**
   * `carga` é a lista da lateral direita (nome 13, bloco mais junto);
   * `projetos` é a da coluna do meio (nome 12, bloco mais espaçado).
   */
  variante?: "carga" | "projetos";
};

/**
 * Lista nome + percentual + barra + legenda. As duas listas do painel são a
 * mesma peça com duas medidas diferentes, então a diferença vive na variante e
 * não em dois blocos de estilo copiados.
 */
export function ListaComBarra({ itens, variante = "carga" }: ListaComBarraProps) {
  const carga = variante === "carga";
  const bloco = {
    display: "flex", flexDirection: "column" as const,
    gap: carga ? 16 : 13,
    marginTop: carga ? 10 : 15,
  };
  return (
    <div className="mb-stagger" style={bloco}>
      {itens.map((i) => (
        <div key={i.nome}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: carga ? 13 : 12.5, lineHeight: 1.45, color: carga ? "var(--p-carga-nome, #1f1f23)" : "var(--p-texto, #1d1d1f)", fontWeight: carga ? 500 : undefined }}>
            <span style={carga ? undefined : { fontSize: 13.5, fontWeight: 500, lineHeight: 1.45 }}>{i.nome}</span>
            <span style={{ color: "var(--p-suave, #6e6e73)", fontWeight: undefined }}>{i.pct}%</span>
          </div>
          <BarraProgresso pct={i.pct} mt={carga ? 9 : 6} cor={i.cor} />
          {i.legenda !== undefined && (
            <div style={{ fontSize: carga ? 12 : 12.5, lineHeight: 1.45, color: carga ? "var(--p-carga-sub, #6e6e75)" : "var(--p-fraco, #9a9aa0)", marginTop: carga ? 8 : 5 }}>
              {i.legenda}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
