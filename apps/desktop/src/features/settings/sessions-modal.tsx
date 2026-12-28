import { useEffect, useState } from "react";
import { Button, Modal } from "@monitorboard/ui-kit";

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

/** "há 5min", "há 3h", "há 2 dias" — o mesmo texto da tela antiga. */
export function desdeQuando(iso: string, agora = Date.now()): string {
  const segundos = (agora - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(segundos) || segundos < 90) return "agora";
  if (segundos < 3600) return `há ${Math.round(segundos / 60)}min`;
  if (segundos < 86400) return `há ${Math.round(segundos / 3600)}h`;
  return `há ${Math.round(segundos / 86400)} dias`;
}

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
        if (vivo) setErro("Não foi possível carregar as sessões.");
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
      setErro("Não foi possível encerrar a sessão.");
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
      setErro("Não foi possível encerrar as outras sessões.");
    } finally {
      setEncerrando(null);
    }
  }

  const outras = sessoes.filter((s) => !s.current).length;

  return (
    <Modal
      aberto={aberto}
      onFechar={aoFechar}
      titulo="Sessões ativas"
      descricao="Encerre o que você não reconhece."
      tamanho="md"
      acoes={
        <>
          {outras > 0 ? (
            <Button variante="fantasma" carregando={encerrando === "todas"} onClick={() => void encerrarTodas()}>
              Encerrar as outras
            </Button>
          ) : null}
          <Button variante="primaria" onClick={aoFechar}>
            Fechar
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {carregando ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>Carregando sessões…</p>
        ) : sessoes.length === 0 && !erro ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>Nenhuma sessão ativa.</p>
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
                  {[s.browser, s.os].filter(Boolean).join(" · ") || "Dispositivo desconhecido"}
                  {s.current ? " (esta)" : ""}
                </span>
                <span style={{ fontSize: 12, color: "var(--mb-text-2)" }}>
                  {[s.location, s.ip].filter(Boolean).join(" · ") || "sem localização"} · {desdeQuando(s.lastUsed)}
                </span>
              </div>
              {s.current ? null : (
                <div style={{ marginLeft: "auto" }}>
                  <Button tamanho="sm" variante="secundaria" carregando={encerrando === s.id} onClick={() => void encerrar(s.id)}>
                    Encerrar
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
