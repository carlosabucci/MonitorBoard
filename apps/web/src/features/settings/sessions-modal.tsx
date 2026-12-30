import { useEffect, useState } from "react";
import { Button, Modal } from "@monitorboard/ui-kit";
import { desdeQuando } from "./desde-quando";
import { texto } from "@monitorboard/i18n";

/**
 * Sessões ativas, na tela nova de Preferências.
 *
 * O `SessionsModal` antigo fazia três coisas certas que valem manter: carregar
 * ao abrir, marcar a sessão atual e não deixar encerrar a própria. Aqui as
 * chamadas vêm de fora (`aoCarregar`, `aoEncerrar`, `aoEncerrarTodas`), então a
 * tela não conhece `authApi`.
 */
export type SessaoAtiva = {
  id: string;
  browser?: string;
  os?: string;
  ip?: string;
  location?: string;
  current: boolean;
  lastUsed: string;
};

export type SessionsModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  aoCarregar: () => Promise<SessaoAtiva[]>;
  aoEncerrar: (id: string) => Promise<void>;
  aoEncerrarTodas: () => Promise<void>;
};

export function SessionsModal({ aberto, aoFechar, aoCarregar, aoEncerrar, aoEncerrarTodas }: SessionsModalProps) {
  const [sessoes, setSessoes] = useState<SessaoAtiva[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [encerrando, setEncerrando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    setCarregando(true);
    setErro(null);
    aoCarregar()
      .then((lista) => {
        if (vivo) setSessoes(Array.isArray(lista) ? lista : []);
      })
      .catch(() => {
        if (vivo) setErro(texto("preferencias.sessoes.erroCarregar"));
      })
      .finally(() => {
        if (vivo) setCarregando(false);
      });
    return () => {
      vivo = false;
    };
  }, [aberto, aoCarregar]);

  async function encerrar(id: string) {
    setEncerrando(id);
    setErro(null);
    try {
      await aoEncerrar(id);
      setSessoes((p) => p.filter((s) => s.id !== id));
    } catch {
      setErro(texto("preferencias.sessoes.erroEncerrar"));
    } finally {
      setEncerrando(null);
    }
  }

  async function encerrarTodas() {
    setEncerrando("todas");
    setErro(null);
    try {
      await aoEncerrarTodas();
      setSessoes((p) => p.filter((s) => s.current));
    } catch {
      setErro(texto("preferencias.sessoes.erroEncerrarOutras"));
    } finally {
      setEncerrando(null);
    }
  }

  const outras = sessoes.filter((s) => !s.current).length;

  return (
    <Modal
      aberto={aberto}
      onFechar={aoFechar}
      titulo={texto("preferencias.sessoes.titulo")}
      descricao={texto("preferencias.sessoes.descricao")}
      tamanho="md"
      acoes={
        <>
          {outras > 0 ? (
            <Button variante="fantasma" carregando={encerrando === "todas"} onClick={() => void encerrarTodas()}>
              {texto("preferencias.sessoes.encerrarOutras")}
            </Button>
          ) : null}
          <Button variante="primaria" onClick={aoFechar}>
            {texto("comum.fechar")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {carregando ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>{texto("preferencias.sessoes.carregando")}</p>
        ) : sessoes.length === 0 && !erro ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>{texto("preferencias.sessoes.vazio")}</p>
        ) : (
          sessoes.map((s) => (
            <div
              key={s.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--mb-border)",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>
                  {[s.browser, s.os].filter(Boolean).join(" · ") || texto("preferencias.sessoes.dispositivo")}
                  {s.current ? ` ${texto("preferencias.sessoes.esta")}` : ""}
                </span>
                <span style={{ fontSize: 12, color: "var(--mb-text-2)" }}>
                  {[s.location, s.ip].filter(Boolean).join(" · ") || texto("preferencias.sessoes.semLocalizacao")} · {desdeQuando(s.lastUsed)}
                </span>
              </div>
              {s.current ? null : (
                <div style={{ marginLeft: "auto" }}>
                  <Button tamanho="sm" variante="secundaria" carregando={encerrando === s.id} onClick={() => void encerrar(s.id)}>
                    {texto("preferencias.sessoes.encerrar")}
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
            {erro}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
