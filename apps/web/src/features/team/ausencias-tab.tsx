import { useCallback, useEffect, useState } from "react";
import { Button, CartaoPainel, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import {
  ausenciasApi,
  type Ausencia,
  type PedidoDeAusencia,
  type SaldoDeAusencias,
  type SituacaoAusencia,
  type TipoAusencia,
} from "../../api";
import { PedirAusenciaModal } from "./pedir-ausencia-modal";
import { formatarData } from "../../lib/format";

/**
 * A aba Ausências da Equipe (#957).
 *
 * É onde se pede, se aprova e onde o saldo aparece. A API é a dona das regras:
 * ela conta os dias úteis, recusa pedido sem antecedência e esconde o tipo da
 * ausência médica de outra pessoa (que aqui vira "Indisponível"). A tela não
 * recalcula nada disso.
 */

const CHAVE_TIPO: Record<TipoAusencia, ChaveSemVariaveis> = {
  ferias: "ausencias.tipo.ferias",
  folga: "ausencias.tipo.folga",
  licenca: "ausencias.tipo.licenca",
  ausencia_medica: "ausencias.tipo.ausencia_medica",
};

const CHAVE_ESTADO: Record<SituacaoAusencia, ChaveSemVariaveis> = {
  solicitado: "ausencias.estado.solicitado",
  aprovado: "ausencias.estado.aprovado",
  recusado: "ausencias.estado.recusado",
  cancelado: "ausencias.estado.cancelado",
};

/**
 * "2027-01-12" vira "12/01/2027" pelo formatador do app.
 *
 * A data da API é dia, não instante: o meio-dia UTC garante que o fuso do app
 * não empurre o dia para a véspera.
 */
function dia(iso: string) {
  return formatarData(`${iso}T12:00:00Z`);
}

export type AusenciasTabProps = {
  /** A lista da equipe, só para trocar `userId` por nome. */
  membros?: { id: string; nome: string }[];
  /** Quem gerencia a equipe decide os pedidos e enxerga o tipo sensível. */
  podeGerir?: boolean;
  /** Quem está logado: ninguém decide nem cancela o pedido de outra pessoa. */
  euId?: string;
};

export function AusenciasTab({ membros = [], podeGerir = false, euId }: AusenciasTabProps) {
  const [lista, setLista] = useState<Ausencia[]>([]);
  const [saldo, setSaldo] = useState<SaldoDeAusencias | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [falha, setFalha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pedidoAberto, setPedidoAberto] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setFalha(false);
    try {
      const [ausencias, saldoAtual] = await Promise.all([ausenciasApi.listar(), ausenciasApi.saldo()]);
      setLista(ausencias);
      setSaldo(saldoAtual);
    } catch {
      setFalha(true);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const nomeDe = (id: string) => membros.find((m) => m.id === id)?.nome ?? "—";

  const pedir = async (pedido: PedidoDeAusencia) => {
    const criada = await ausenciasApi.pedir(pedido);
    setLista((atual) => [criada, ...atual]);
    // Sobreposição avisa, não bloqueia: duas pessoas de férias no mesmo time é
    // decisão do gestor, não regra do sistema.
    setAviso(criada.overlaps.length > 0 ? texto("ausencias.aviso.sobreposicao", undefined, { n: criada.overlaps.length }) : null);
    void carregar();
  };

  const decidir = async (ausencia: Ausencia, decisao: "aprovado" | "recusado") => {
    setErro(null);
    try {
      const atualizada = await ausenciasApi.decidir(ausencia.id, decisao);
      setLista((atual) => atual.map((a) => (a.id === atualizada.id ? atualizada : a)));
    } catch {
      setErro(texto("ausencias.erro.decidir"));
    }
  };

  const cancelar = async (ausencia: Ausencia) => {
    setErro(null);
    try {
      await ausenciasApi.cancelar(ausencia.id);
      setLista((atual) => atual.map((a) => (a.id === ausencia.id ? { ...a, status: "cancelado" } : a)));
    } catch {
      setErro(texto("ausencias.erro.cancelar"));
    }
  };

  const colunas: Coluna<Ausencia>[] = [
    ...(podeGerir
      ? [
          {
            chave: "pessoa",
            titulo: texto("ausencias.coluna.pessoa"),
            largura: 200,
            comparar: (a: Ausencia, b: Ausencia) => nomeDe(a.userId).localeCompare(nomeDe(b.userId), "pt-BR"),
            render: (a: Ausencia) => <span style={{ fontWeight: 500 }}>{nomeDe(a.userId)}</span>,
          },
        ]
      : []),
    {
      chave: "tipo",
      titulo: texto("ausencias.coluna.tipo"),
      largura: 160,
      // Tipo nulo é a API protegendo a ausência médica de outra pessoa.
      render: (a: Ausencia) => (
        <span style={{ color: "var(--mb-text-2)" }}>
          {a.kind ? texto(CHAVE_TIPO[a.kind]) : texto("ausencias.tipo.oculto")}
        </span>
      ),
    },
    {
      chave: "periodo",
      titulo: texto("ausencias.coluna.periodo"),
      largura: 190,
      comparar: (a: Ausencia, b: Ausencia) => a.startDate.localeCompare(b.startDate),
      render: (a: Ausencia) => (
        <span style={{ color: "var(--mb-text-2)" }}>
          {dia(a.startDate)} – {dia(a.endDate)}
        </span>
      ),
    },
    {
      chave: "dias",
      titulo: texto("ausencias.coluna.dias"),
      largura: 90,
      comparar: (a: Ausencia, b: Ausencia) => a.days - b.days,
      render: (a: Ausencia) => <span style={{ color: "var(--mb-text-2)" }}>{a.days}</span>,
    },
    {
      chave: "estado",
      titulo: texto("ausencias.coluna.estado"),
      largura: 130,
      render: (a: Ausencia) => (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12.5,
            color: a.status === "aprovado" ? "var(--mb-text)" : "var(--mb-text-2)",
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: 999,
              flex: "0 0 auto",
              background:
                a.status === "aprovado"
                  ? "var(--mb-accent)"
                  : a.status === "recusado"
                    ? "#b54708"
                    : "var(--mb-text-3)",
            }}
            aria-hidden="true"
          />
          {texto(CHAVE_ESTADO[a.status])}
        </span>
      ),
    },
    {
      chave: "acoes",
      titulo: texto("ausencias.coluna.acoes"),
      largura: 220,
      render: (a: Ausencia) => {
        const minha = euId !== undefined && a.userId === euId;
        if (a.status === "solicitado" && podeGerir && !minha) {
          return (
            <span style={{ display: "inline-flex", gap: 6 }}>
              <Button tamanho="sm" variante="primaria" onClick={() => void decidir(a, "aprovado")}>
                {texto("ausencias.aprovar")}
              </Button>
              <Button tamanho="sm" variante="secundaria" onClick={() => void decidir(a, "recusado")}>
                {texto("ausencias.recusar")}
              </Button>
            </span>
          );
        }
        if (a.status === "solicitado" && minha) {
          return (
            <Button tamanho="sm" variante="secundaria" onClick={() => void cancelar(a)}>
              {texto("ausencias.cancelar")}
            </Button>
          );
        }
        return <span style={{ color: "var(--mb-text-3)" }}>—</span>;
      },
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {falha ? (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: "#b42318" }}>
          {texto("ausencias.erro.carregar")}
        </p>
      ) : null}
      {erro ? (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: "#b42318" }}>
          {erro}
        </p>
      ) : null}
      {aviso ? (
        <p role="status" style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
          {aviso}
        </p>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
        {[
          { rotulo: texto("ausencias.saldo.disponivel"), valor: saldo?.availableDays ?? 0 },
          { rotulo: texto("ausencias.saldo.gozados"), valor: saldo?.takenDays ?? 0 },
          { rotulo: texto("ausencias.saldo.pendentes"), valor: saldo?.pendingDays ?? 0 },
        ].map((kpi) => (
          <div
            key={kpi.rotulo}
            style={{
              border: "1px solid var(--mb-border)",
              borderRadius: 12,
              padding: "14px 16px",
              background: "var(--mb-surface)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{kpi.rotulo}</span>
            <span style={{ fontSize: 22, fontWeight: 600, lineHeight: 1.1 }}>
              {carregando && !saldo ? "—" : kpi.valor}
            </span>
          </div>
        ))}
      </div>

      <CartaoPainel
        titulo={texto("ausencias.lista.titulo")}
        subtitulo={texto("ausencias.lista.nota", undefined, { n: lista.length })}
        acoes={
          <Button variante="primaria" onClick={() => setPedidoAberto(true)}>
            {texto("ausencias.pedir")}
          </Button>
        }
      >
        {lista.length === 0 ? (
          <div style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
            {carregando ? texto("comum.carregando") : texto("ausencias.vazio")}
          </div>
        ) : (
          <Table
            larguraMinima={podeGerir ? 990 : 790}
            rotulo={texto("ausencias.lista.titulo")}
            colunas={colunas}
            linhas={lista}
            chave={(a) => a.id}
          />
        )}
      </CartaoPainel>

      <PedirAusenciaModal aberto={pedidoAberto} onFechar={() => setPedidoAberto(false)} aoSalvar={pedir} />
    </div>
  );
}
