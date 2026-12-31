import { useState } from "react";
import { Button, Field, Modal, Select } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import type { PedidoDeAusencia, TipoAusencia } from "../../api";

/**
 * O pedido de ausência, aberto na aba Ausências da Equipe (#957).
 *
 * A tela não conta os dias: quem conta é o servidor, em dias úteis. Aqui só
 * entram o tipo, as duas datas e uma observação opcional.
 */

/** Os tipos que a API aceita (`AbsenceKind`), na ordem em que a tela mostra. */
const TIPOS: TipoAusencia[] = ["ferias", "folga", "licenca", "ausencia_medica"];

export type PedirAusenciaModalProps = {
  aberto: boolean;
  onFechar: () => void;
  /** Envia para a API. O modal só fecha quando o pedido é aceito. */
  aoSalvar: (pedido: PedidoDeAusencia) => Promise<void>;
};

export function PedirAusenciaModal({ aberto, onFechar, aoSalvar }: PedirAusenciaModalProps) {
  const [tipo, setTipo] = useState<TipoAusencia>("ferias");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [nota, setNota] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const fechar = () => {
    if (salvando) return;
    setErro(null);
    onFechar();
  };

  const salvar = async () => {
    setErro(null);
    if (!inicio || !fim) {
      setErro(texto("ausencias.pedido.erro.datas"));
      return;
    }
    if (fim < inicio) {
      setErro(texto("ausencias.pedido.erro.ordem"));
      return;
    }
    setSalvando(true);
    try {
      await aoSalvar({
        kind: tipo,
        startDate: inicio,
        endDate: fim,
        ...(nota.trim() ? { note: nota.trim() } : {}),
      });
      setTipo("ferias");
      setInicio("");
      setFim("");
      setNota("");
      onFechar();
    } catch {
      setErro(texto("ausencias.pedido.erro.enviar"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("ausencias.pedido.titulo")}
      descricao={texto("ausencias.pedido.descricao")}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("comum.cancelar")}
          </Button>
          <Button variante="primaria" carregando={salvando} onClick={() => void salvar()}>
            {texto("ausencias.pedido.enviar")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Select
          rotulo={texto("ausencias.pedido.tipo")}
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoAusencia)}
          opcoes={TIPOS.map((t) => ({ valor: t, rotulo: texto(`ausencias.tipo.${t}`) }))}
        />
        <Field
          rotulo={texto("ausencias.pedido.inicio")}
          type="date"
          value={inicio}
          onChange={(e) => setInicio(e.target.value)}
        />
        <Field
          rotulo={texto("ausencias.pedido.fim")}
          type="date"
          value={fim}
          onChange={(e) => setFim(e.target.value)}
        />
        <Field
          rotulo={texto("ausencias.pedido.nota")}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "#b42318" }}>
            {erro}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
