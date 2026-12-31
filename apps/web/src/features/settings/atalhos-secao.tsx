import { useCallback, useEffect, useState } from "react";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import {
  ATALHOS_PADRAO,
  PAPEIS,
  aplicarAtalho,
  atalhoSalvo,
  atalhoDoEvento,
  descreverAtalho,
  esquecerAtalho,
  papeisEmConflito,
  trocarNoCasco,
  type Papel,
} from "../../platform/atalhos";

/**
 * Configurações › Atalhos (#868).
 *
 * Três atalhos globais, um por papel. A tela não decide nada sozinha: quem diz
 * se a combinação está livre é o casco (o sistema operacional), e a preferência
 * só é gravada depois que ele aceitou — é o que `aplicarAtalho` garante.
 *
 * Por isso a única coisa que esta tela faz de esperta é **capturar a tecla** e
 * mostrar o motivo quando o casco recusa.
 */

const ROTULO_DO_PAPEL: Record<Papel, ChaveSemVariaveis> = {
  "alternar-janela": "preferencias.atalhos.alternarJanela",
  "nova-tarefa": "preferencias.atalhos.novaTarefa",
  paleta: "preferencias.atalhos.paleta",
};

const DESCRICAO_DO_PAPEL: Record<Papel, ChaveSemVariaveis> = {
  "alternar-janela": "preferencias.atalhos.alternarJanelaNota",
  "nova-tarefa": "preferencias.atalhos.novaTarefaNota",
  paleta: "preferencias.atalhos.paletaNota",
};

export function AtalhosSecao() {
  const [gravando, setGravando] = useState<Papel | null>(null);
  const [aviso, setAviso] = useState<{ papel: Papel; texto: string } | null>(null);
  const [, forcarRender] = useState(0);
  const noApp = typeof globalThis !== "undefined" && "__TAURI_INTERNALS__" in globalThis;

  const aplicar = useCallback(async (papel: Papel, novo: string) => {
    const resultado = await aplicarAtalho(papel, novo);
    if (!resultado.ok) {
      setAviso({ papel, texto: resultado.motivo });
      return;
    }
    setAviso(null);
    setGravando(null);
    forcarRender((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!gravando) return;
    const aoTeclar = (evento: KeyboardEvent) => {
      // `Esc` sai da captura: a pessoa desistiu, e isso não é erro.
      if (evento.key === "Escape") {
        evento.preventDefault();
        setGravando(null);
        setAviso(null);
        return;
      }
      const atalho = atalhoDoEvento({
        key: evento.key,
        ctrlKey: evento.ctrlKey,
        metaKey: evento.metaKey,
        altKey: evento.altKey,
        shiftKey: evento.shiftKey,
      });
      if (!atalho) return; // ainda não é atalho: só modificador, ou tecla solta
      evento.preventDefault();
      const papel = gravando;
      const conflito = papeisEmConflito(atalho, papel);
      if (conflito.length > 0) {
        // O choque entre papéis do próprio app a gente vê aqui, sem incomodar o casco.
        setAviso({ papel, texto: texto("preferencias.atalhos.emUso", undefined, { atalho }) });
        return;
      }
      void aplicar(papel, atalho);
    };
    document.addEventListener("keydown", aoTeclar, true);
    return () => document.removeEventListener("keydown", aoTeclar, true);
  }, [gravando, aplicar]);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, lineHeight: "20px", color: "var(--mb-text)" }}>
        {texto("preferencias.secao.atalhos")}
      </h2>
      <p style={{ margin: "6px 0 10px", fontSize: 12.5, lineHeight: "18px", color: "var(--mb-text-3)" }}>
        {noApp
          ? texto("preferencias.atalhos.nota")
          : texto("preferencias.atalhos.soNoApp")}
      </p>

      {PAPEIS.map((papel) => {
        const atual = atalhoSalvo(papel);
        const ehPadrao = atual === ATALHOS_PADRAO[papel];
        return (
          <div
            key={papel}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 0",
              borderTop: "1px solid var(--mb-line)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 550, color: "var(--mb-text)" }}>
                {texto(ROTULO_DO_PAPEL[papel])}
              </div>
              <div style={{ fontSize: 12, color: "var(--mb-text-3)", marginTop: 2 }}>
                {texto(DESCRICAO_DO_PAPEL[papel])}
              </div>
              {aviso?.papel === papel ? (
                <div role="alert" style={{ fontSize: 12, color: "var(--mb-red)", marginTop: 4 }}>
                  {aviso.texto}
                </div>
              ) : null}
            </div>

            <kbd
              aria-label={texto("preferencias.atalhos.atalhoDe", undefined, { papel: texto(ROTULO_DO_PAPEL[papel]) })}
              style={{
                fontFamily: "inherit",
                fontSize: 12,
                padding: "4px 8px",
                borderRadius: 6,
                border: "1px solid var(--mb-line)",
                color: "var(--mb-text-2)",
                whiteSpace: "nowrap",
              }}
            >
              {gravando === papel ? texto("preferencias.atalhos.gravando") : descreverAtalho(atual)}
            </kbd>

            <button
              type="button"
              className="mb-btn mb-btn-secundario"
              onClick={() => {
                setAviso(null);
                setGravando(gravando === papel ? null : papel);
              }}
            >
              {gravando === papel ? texto("preferencias.atalhos.cancelar") : texto("preferencias.atalhos.alterar")}
            </button>

            {!ehPadrao ? (
              <button
                type="button"
                className="mb-btn mb-btn-fantasma"
                onClick={() => {
                  // Voltar ao padrão também passa pelo casco: registrar antes de gravar.
                  void trocarNoCasco(papel, atual, ATALHOS_PADRAO[papel]).then((r) => {
                    if (!r.ok) {
                      setAviso({ papel, texto: r.motivo });
                      return;
                    }
                    esquecerAtalho(papel);
                    setAviso(null);
                    forcarRender((n) => n + 1);
                  });
                }}
              >
                {texto("preferencias.atalhos.padrao")}
              </button>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
