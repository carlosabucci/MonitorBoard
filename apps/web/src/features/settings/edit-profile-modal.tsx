import { useEffect, useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";

/**
 * Editar perfil, na tela nova de Preferências.
 *
 * O modal existia só dentro do `PageSettings`, com CSS próprio e um "Salvar" que
 * mudava o estado local e nada mais: recarregava o app, o nome voltava. Aqui o
 * salvamento vai para quem chamou (`aoSalvar`), que é quem fala com a API.
 *
 * O telefone saiu: o campo existia na tela antiga e não era salvo em lugar
 * nenhum — nem o `UpdateUserSchema` do servidor aceita telefone.
 */
export type PerfilEditado = { nome: string; departamento: string };

export type EditProfileModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  nome: string;
  departamento: string;
  email?: string;
  /** Pode ser async: o botão mostra "Salvando" enquanto não resolve. */
  aoSalvar: (perfil: PerfilEditado) => void | Promise<void>;
};

export function EditProfileModal({
  aberto,
  aoFechar,
  nome: nomeInicial,
  departamento: departamentoInicial,
  email,
  aoSalvar,
}: EditProfileModalProps) {
  const [nome, setNome] = useState(nomeInicial);
  const [departamento, setDepartamento] = useState(departamentoInicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Reabrir depois de cancelar começa do perfil salvo, não do rascunho anterior.
  useEffect(() => {
    if (!aberto) return;
    setNome(nomeInicial);
    setDepartamento(departamentoInicial);
    setErro(null);
  }, [aberto, nomeInicial, departamentoInicial]);

  async function salvar() {
    if (!nome.trim()) {
      setErro(texto("preferencias.perfil.erroNome"));
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await aoSalvar({ nome: nome.trim(), departamento: departamento.trim() });
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : texto("preferencias.perfil.erro"));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={aoFechar}
      titulo={texto("preferencias.perfil.titulo")}
      descricao={texto("preferencias.perfil.descricao")}
      tamanho="sm"
      acoes={
        <>
          <Button variante="fantasma" onClick={aoFechar}>
            {texto("comum.cancelar")}
          </Button>
          <Button variante="primaria" carregando={salvando} onClick={() => void salvar()}>
            {texto("comum.salvar")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Field rotulo={texto("preferencias.perfil.nome")} value={nome} onChange={(e) => setNome(e.target.value)} />
        <Field rotulo={texto("preferencias.perfil.departamento")} value={departamento} onChange={(e) => setDepartamento(e.target.value)} />
        {email ? (
          <Field
            rotulo="Email"
            value={email}
            readOnly
            disabled
            dica={texto("preferencias.perfil.emailDica")}
          />
        ) : null}
        {erro ? (
          <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
            {erro}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
