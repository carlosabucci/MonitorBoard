import { useCallback, useEffect, useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { modelosDeComunicadoApi, type ModeloDeComunicado } from "../../api";

/**
 * Modelos de comunicado (#1083), abertos pelo item "Modelos" do ⋯ de Comunicados.
 *
 * Modelo é o texto que se repete — manutenção, fim de trimestre, boas-vindas.
 * Não é comunicado publicado: não entra na lista, não conta leitura e não
 * notifica ninguém. Apagar um modelo não apaga comunicado nenhum que tenha
 * saído dele, porque o comunicado guarda o texto, não uma referência viva.
 */
export type ModelosDeComunicadoProps = {
  aberto: boolean;
  onFechar: () => void;
};

export function ModelosDeComunicado({ aberto, onFechar }: ModelosDeComunicadoProps) {
  const [modelos, setModelos] = useState<ModeloDeComunicado[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [corpo, setCorpo] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const [salvando, setSalvando] = useState(false);
  /** Qual modelo está pedindo confirmação: apagar é em dois toques. */
  const [confirmando, setConfirmando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setModelos(await modelosDeComunicadoApi.listar());
    } catch {
      setErro(texto("comunicados.modelos.erro"));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (aberto) void carregar();
  }, [aberto, carregar]);

  const criar = async () => {
    setErro(null);
    if (!titulo.trim() || !corpo.trim()) {
      setErro(texto("comunicados.modelos.erro.obrigatorios"));
      return;
    }
    setSalvando(true);
    try {
      const novo = await modelosDeComunicadoApi.criar({
        title: titulo.trim(),
        body: corpo.trim(),
        ...(etiqueta.trim() ? { tag: etiqueta.trim() } : {}),
      });
      setModelos((atual) => [novo, ...atual]);
      setTitulo("");
      setCorpo("");
      setEtiqueta("");
      setCriando(false);
    } catch {
      setErro(texto("comunicados.modelos.erro"));
    } finally {
      setSalvando(false);
    }
  };

  const apagar = async (modelo: ModeloDeComunicado) => {
    setErro(null);
    try {
      await modelosDeComunicadoApi.apagar(modelo.id);
      setModelos((atual) => atual.filter((m) => m.id !== modelo.id));
      setAviso(texto("comunicados.modelos.apagado"));
      setConfirmando(null);
    } catch {
      setErro(texto("comunicados.modelos.erro"));
    }
  };

  const copiar = async (modelo: ModeloDeComunicado) => {
    setErro(null);
    try {
      await navigator.clipboard.writeText(modelo.body);
      setAviso(texto("comunicados.modelos.copiado"));
    } catch {
      setErro(texto("comunicados.modelos.erro"));
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo={texto("comunicados.modelos.titulo")}
      descricao={texto("comunicados.modelos.descricao")}
      acoes={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            {texto("comum.fechar")}
          </Button>
          <Button variante="primaria" onClick={() => setCriando((v) => !v)}>
            {texto("comunicados.modelos.novo")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "#b42318" }}>
            {erro}
          </p>
        ) : null}
        {aviso ? (
          <p role="status" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-text-2)" }}>
            {aviso}
          </p>
        ) : null}

        {criando ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, border: "1px solid var(--mb-border)", borderRadius: 12, padding: 12 }}>
            <Field rotulo={texto("comunicados.modelos.campo.titulo")} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            <Field rotulo={texto("comunicados.modelos.campo.corpo")} value={corpo} onChange={(e) => setCorpo(e.target.value)} />
            <Field rotulo={texto("comunicados.modelos.campo.etiqueta")} value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} />
            <div>
              <Button variante="primaria" tamanho="sm" carregando={salvando} onClick={() => void criar()}>
                {texto("comunicados.modelos.salvar")}
              </Button>
            </div>
          </div>
        ) : null}

        {modelos.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-3)" }}>
            {carregando ? texto("comum.carregando") : texto("comunicados.modelos.vazio")}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {modelos.map((modelo) => (
              <li
                key={modelo.id}
                style={{ border: "1px solid var(--mb-border)", borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{modelo.title}</span>
                  {modelo.tag ? (
                    <span
                      style={{
                        fontSize: 11.5,
                        padding: "1px 8px",
                        borderRadius: 999,
                        background: modelo.tagBg,
                        color: modelo.tagColor,
                      }}
                    >
                      {modelo.tag}
                    </span>
                  ) : null}
                </span>
                <span style={{ fontSize: 13, color: "var(--mb-text-2)", whiteSpace: "pre-wrap" }}>{modelo.body}</span>
                {confirmando === modelo.id ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {/* Apagar é em dois toques, como sessão, conta e importação:
                        o primeiro clique vira a pergunta, e é ela que carrega o
                        aviso de que os comunicados ficam. */}
                    <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>
                      {texto("comunicados.modelos.confirmar")}
                    </span>
                    <Button tamanho="sm" variante="perigo" onClick={() => void apagar(modelo)}>
                      {texto("comunicados.modelos.apagarMesmo")}
                    </Button>
                    <Button tamanho="sm" variante="fantasma" onClick={() => setConfirmando(null)}>
                      {texto("comum.cancelar")}
                    </Button>
                  </span>
                ) : (
                  <span style={{ display: "flex", gap: 6 }}>
                    <Button tamanho="sm" variante="secundaria" onClick={() => void copiar(modelo)}>
                      {texto("comunicados.modelos.copiar")}
                    </Button>
                    <Button tamanho="sm" variante="fantasma" onClick={() => setConfirmando(modelo.id)}>
                      {texto("comunicados.modelos.apagar")}
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
