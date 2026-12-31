import { useState } from "react";
import { Button } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { linkPublicoApi, type LinkPublicoDaVaga } from "../../api";

/**
 * O link público de candidatura, dentro da vaga (#966).
 *
 * O link não pede login: quem tem o endereço se candidata. Por isso a tela diz
 * o que ele faz, mostra o endereço inteiro para copiar e deixa desligar em um
 * clique — sem esconder que desligar derruba quem já recebeu o link.
 */
export type LinkPublicoDaVagaProps = {
  vagaId: string;
};

/** "2027-02-01T12:00:00Z" vira "01/02/2027". */
function comoData(iso: string) {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return data.toLocaleDateString("pt-BR");
}

export function LinkPublicoDaVaga({ vagaId }: LinkPublicoDaVagaProps) {
  const [link, setLink] = useState<LinkPublicoDaVaga | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const gerar = async () => {
    setErro(null);
    setOcupado(true);
    try {
      setLink(await linkPublicoApi.gerar(vagaId));
    } catch {
      setErro(texto("vaga.link.erro"));
    } finally {
      setOcupado(false);
    }
  };

  const desligar = async () => {
    setErro(null);
    setOcupado(true);
    try {
      await linkPublicoApi.desligar(vagaId);
      setLink(null);
      setAviso(texto("vaga.link.desligado"));
    } catch {
      setErro(texto("vaga.link.erro"));
    } finally {
      setOcupado(false);
    }
  };

  const copiar = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setAviso(texto("vaga.link.copiado"));
    } catch {
      setErro(texto("vaga.link.erro"));
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
      <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>{texto("vaga.link.descricao")}</p>

      {link ? (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <input
              aria-label={texto("vaga.link.campo")}
              value={link.url}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              style={{
                flex: "1 1 320px",
                minWidth: 0,
                fontSize: 13,
                padding: "8px 10px",
                borderRadius: 10,
                border: "1px solid var(--mb-border)",
                background: "var(--mb-surface-2)",
                color: "var(--mb-text)",
                font: "inherit",
              }}
            />
            <Button tamanho="sm" variante="secundaria" onClick={() => void copiar()}>
              {texto("vaga.link.copiar")}
            </Button>
            <Button tamanho="sm" variante="perigo" onClick={() => void desligar()} carregando={ocupado}>
              {texto("vaga.link.desligar")}
            </Button>
          </div>
          {link.expiresAt ? (
            <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>
              {texto("vaga.link.expira", undefined, { data: comoData(link.expiresAt) })}
            </span>
          ) : null}
        </>
      ) : (
        <div>
          <Button variante="secundaria" tamanho="sm" onClick={() => void gerar()} carregando={ocupado}>
            {texto("vaga.link.gerar")}
          </Button>
        </div>
      )}

      {aviso ? (
        <p role="status" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-text-2)" }}>
          {aviso}
        </p>
      ) : null}
      {erro ? (
        <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "#b42318" }}>
          {erro}
        </p>
      ) : null}
    </div>
  );
}
