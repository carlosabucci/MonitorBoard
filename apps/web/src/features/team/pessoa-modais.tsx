import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";

/**
 * Os formulários dos menus de seção da página da pessoa (`detalhe.html`).
 *
 * A referência tem um lápis (ou ⋯) em cada bloco da coluna da direita. Aqui só
 * existe menu onde existe gravação de verdade: copiar o e-mail (contato), mudar
 * o departamento (`PATCH /users/:id`) e escrever uma nota (`POST /hr/notes`).
 * "Carga de trabalho" não tem fonte no sistema, então não tem menu: botão que
 * não faz nada é o defeito que a #800 fechou.
 */

/**
 * O rodapé do `Modal` fica fora do `<form>`: o botão primário se liga ao
 * formulário por `form` + `id`, que é o que faz o Enter enviar (#1187).
 */
const ID_FORM_NOTA = "mb-nota";
const ID_FORM_FUNCAO = "mb-funcao";

export type NotaDaPessoa = { titulo: string; texto: string };

export type NotaModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  /** Quem grava é a página; erro aqui vira mensagem no formulário. */
  aoSalvar: (nota: NotaDaPessoa) => Promise<void> | void;
};

export function NotaModal({ aberto, aoFechar, aoSalvar }: NotaModalProps) {
  const [titulo, setTitulo] = useState("");
  const [textoDaNota, setTextoDaNota] = useState("");
  const [erroTitulo, setErroTitulo] = useState("");
  const [erroTexto, setErroTexto] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const limpar = () => {
    setTitulo("");
    setTextoDaNota("");
    setErroTitulo("");
    setErroTexto("");
    setErro("");
  };

  const fechar = () => {
    limpar();
    aoFechar();
  };

  const salvar = async () => {
    // Enter agora envia o formulário: sem a guarda, um segundo Enter com a
    // gravação no ar salvaria duas vezes.
    if (salvando) return;
    const tituloLimpo = titulo.trim();
    const textoLimpo = textoDaNota.trim();
    setErroTitulo(tituloLimpo ? "" : texto("pessoa.nota.semTitulo"));
    setErroTexto(textoLimpo ? "" : texto("pessoa.nota.semTexto"));
    if (!tituloLimpo || !textoLimpo) return;

    setErro("");
    setSalvando(true);
    try {
      await aoSalvar({ titulo: tituloLimpo, texto: textoLimpo });
      limpar();
      aoFechar();
    } catch {
      setErro(texto("pessoa.nota.erro"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("pessoa.nota.titulo")}
      tamanho="md"
      rotuloFechar={texto("comum.fechar")}
      acoes={
        <>
          <Button type="button" variante="fantasma" onClick={fechar}>
            {texto("pessoa.cancelar")}
          </Button>
          <Button type="submit" form={ID_FORM_NOTA} variante="primaria" carregando={salvando}>
            {texto("pessoa.nota.salvar")}
          </Button>
        </>
      }
    >
      <form
        id={ID_FORM_NOTA}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <Field
          rotulo={texto("pessoa.nota.campoTitulo")}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          erro={erroTitulo || undefined}
          autoFocus
        />
        <Field
          multilinha
          rotulo={texto("pessoa.nota.campoTexto")}
          value={textoDaNota}
          onChange={(e) => setTextoDaNota(e.target.value)}
          erro={erroTexto || undefined}
        />
        {erro ? (
          <span role="alert" style={{ fontSize: 12.5, color: "var(--mb-danger, #d13b3b)" }}>
            {erro}
          </span>
        ) : null}
      </form>
    </Modal>
  );
}

export type FuncaoModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  departamentoAtual: string;
  aoSalvar: (departamento: string) => Promise<void> | void;
};

/**
 * Só o departamento é editável: é o único campo de função que a API guarda
 * (`UpdateUserSchema`). O cargo vem do papel (`PATCH /users/:id/role`), que é
 * outra permissão e outra tela — oferecer o campo aqui prometeria o que a rota
 * não grava.
 */
export function FuncaoModal({ aberto, aoFechar, departamentoAtual, aoSalvar }: FuncaoModalProps) {
  const [departamento, setDepartamento] = useState(departamentoAtual);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const fechar = () => {
    setDepartamento(departamentoAtual);
    setErro("");
    aoFechar();
  };

  const salvar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro("");
    try {
      await aoSalvar(departamento.trim());
      aoFechar();
    } catch {
      setErro(texto("pessoa.funcao.erro"));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("pessoa.funcao.editar")}
      tamanho="sm"
      rotuloFechar={texto("comum.fechar")}
      acoes={
        <>
          <Button type="button" variante="fantasma" onClick={fechar}>
            {texto("pessoa.cancelar")}
          </Button>
          <Button type="submit" form={ID_FORM_FUNCAO} variante="primaria" carregando={salvando}>
            {texto("pessoa.funcao.salvar")}
          </Button>
        </>
      }
    >
      <form
        id={ID_FORM_FUNCAO}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <Field
          rotulo={texto("pessoa.funcao.departamento")}
          value={departamento}
          onChange={(e) => setDepartamento(e.target.value)}
          autoFocus
        />
        {erro ? (
          <span role="alert" style={{ fontSize: 12.5, color: "var(--mb-danger, #d13b3b)" }}>
            {erro}
          </span>
        ) : null}
      </form>
    </Modal>
  );
}
