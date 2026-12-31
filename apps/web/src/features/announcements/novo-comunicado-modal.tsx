import { useEffect, useState } from "react";
import { Button, Checkbox, Field, Modal, Select } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { criarComunicado, modelosDeComunicadoApi, type ModeloDeComunicado } from "../../api";

/**
 * O formulário de comunicado novo (#1083).
 *
 * Só os campos que `POST /announcements` aceita: título, corpo, etiqueta com as
 * duas cores, fixar no topo e o modelo que preenche o rascunho. Canal e público
 * não entram porque o contrato não os tem — e a tela não manda campo que a API
 * ignora.
 */
export type NovoComunicadoModalProps = {
  aberto: boolean;
  onFechar: () => void;
  /** Chamado depois que a API aceita, para a lista recarregar. */
  aoCriar?: () => void;
};

/** Etiquetas prontas: o par de cores que a lista desenha. */
const ETIQUETAS: { valor: string; bg: string; cor: string; chave: "sistema" | "gestao" | "pessoas" | "produto" }[] = [
  { valor: "Sistema", bg: "#e6f4ff", cor: "#0b62d6", chave: "sistema" },
  { valor: "Gestão", bg: "#efe9ff", cor: "#5b3df5", chave: "gestao" },
  { valor: "Pessoas", bg: "#e7f8ef", cor: "#0a7d4f", chave: "pessoas" },
  { valor: "Produto", bg: "#fff4e5", cor: "#b25e09", chave: "produto" },
];

export function NovoComunicadoModal({ aberto, onFechar, aoCriar }: NovoComunicadoModalProps) {
  const [titulo, setTitulo] = useState("");
  const [corpo, setCorpo] = useState("");
  const [etiqueta, setEtiqueta] = useState(ETIQUETAS[0].valor);
  const [fixado, setFixado] = useState(false);
  const [modelo, setModelo] = useState("");
  const [modelos, setModelos] = useState<ModeloDeComunicado[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // A lista de modelos só é buscada quando o formulário abre: quem escreve sem
  // modelo não paga a chamada.
  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    modelosDeComunicadoApi
      .listar()
      .then((lista) => {
        if (vivo) setModelos(lista);
      })
      .catch(() => {
        if (vivo) setModelos([]);
      });
    return () => {
      vivo = false;
    };
  }, [aberto]);

  const fechar = () => {
    if (salvando) return;
    setErro(null);
    onFechar();
  };

  /**
   * Escolher modelo preenche o rascunho na tela.
   *
   * O `templateId` continua indo junto (o servidor também preenche, como rede
   * de segurança), mas o caminho real é este: a pessoa vê o texto, edita o que
   * quiser e publica. Sem isso, escolher modelo e clicar em publicar levava
   * "título e texto são obrigatórios" com o formulário em branco.
   */
  const escolherModelo = (id: string) => {
    setModelo(id);
    const escolhido = modelos.find((m) => m.id === id);
    if (!escolhido) return;
    setTitulo(escolhido.title);
    setCorpo(escolhido.body);
    if (escolhido.tag) {
      const conhecida = ETIQUETAS.find((e) => e.valor === escolhido.tag);
      setEtiqueta(conhecida ? conhecida.valor : ETIQUETAS[0].valor);
    }
  };

  const salvar = async () => {
    setErro(null);
    if (!titulo.trim() || !corpo.trim()) {
      setErro(texto("comunicados.novo.erro.obrigatorios"));
      return;
    }
    const escolhida = ETIQUETAS.find((e) => e.valor === etiqueta) ?? ETIQUETAS[0];
    setSalvando(true);
    try {
      await criarComunicado({
        title: titulo.trim(),
        body: corpo.trim(),
        tag: escolhida.valor,
        tagBg: escolhida.bg,
        tagColor: escolhida.cor,
        pinned: fixado,
        ...(modelo ? { templateId: modelo } : {}),
      });
      setTitulo("");
      setCorpo("");
      setEtiqueta(ETIQUETAS[0].valor);
      setFixado(false);
      setModelo("");
      aoCriar?.();
      onFechar();
    } catch {
      setErro(texto("comunicados.novo.erro.salvar"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("comunicados.novo.titulo")}
      descricao={texto("comunicados.novo.descricao")}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("comum.cancelar")}
          </Button>
          <Button variante="primaria" carregando={salvando} onClick={() => void salvar()}>
            {texto("comunicados.novo.publicar")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {modelos.length > 0 ? (
          <Select
            rotulo={texto("comunicados.novo.modelo")}
            value={modelo}
            onChange={(e) => escolherModelo(e.target.value)}
            opcoes={[
              { valor: "", rotulo: texto("comunicados.novo.semModelo") },
              ...modelos.map((m) => ({ valor: m.id, rotulo: m.title })),
            ]}
          />
        ) : null}
        <Field rotulo={texto("comunicados.novo.campo.titulo")} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        <Field rotulo={texto("comunicados.novo.campo.corpo")} value={corpo} onChange={(e) => setCorpo(e.target.value)} />
        <Select
          rotulo={texto("comunicados.novo.campo.etiqueta")}
          value={etiqueta}
          onChange={(e) => setEtiqueta(e.target.value)}
          opcoes={ETIQUETAS.map((e) => ({ valor: e.valor, rotulo: e.valor }))}
        />
        <Checkbox rotulo={texto("comunicados.novo.fixar")} marcado={fixado} aoMudar={setFixado} />
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "#b42318" }}>
            {erro}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
