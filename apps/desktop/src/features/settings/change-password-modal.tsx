import { useState } from "react";
import { Button, Field, Modal } from "@monitorboard/ui-kit";

/**
 * Alterar senha, na tela nova de Preferências.
 *
 * O formulário vivia dentro do `SecurityModal` do `PageSettings`, junto com o
 * 2FA e as sessões, tudo em CSS próprio. Aqui é só a senha: três campos, a
 * mesma validação de antes (senha atual obrigatória, nova com 8+ e confirmação
 * igual) e o erro da API mostrado no lugar de sumir.
 *
 * Quem salva é quem chama (`aoAlterarSenha`), que fala com `authApi`.
 */
export type TrocaDeSenha = { senhaAtual: string; novaSenha: string };

export type ChangePasswordModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  aoAlterarSenha: (dados: TrocaDeSenha) => void | Promise<void>;
};

export function ChangePasswordModal({ aberto, aoFechar, aoAlterarSenha }: ChangePasswordModalProps) {
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [trocada, setTrocada] = useState(false);

  function limpar() {
    setSenhaAtual("");
    setNovaSenha("");
    setConfirmacao("");
    setErro(null);
    setTrocada(false);
  }

  function fechar() {
    limpar();
    aoFechar();
  }

  async function salvar() {
    setErro(null);
    if (!senhaAtual) return setErro("Informe a senha atual.");
    if (novaSenha.length < 8) return setErro("A nova senha precisa de pelo menos 8 caracteres.");
    if (novaSenha !== confirmacao) return setErro("As senhas não coincidem.");

    setSalvando(true);
    try {
      await aoAlterarSenha({ senhaAtual, novaSenha });
      setTrocada(true);
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmacao("");
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : "Não foi possível alterar a senha.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo="Alterar senha"
      descricao="A nova senha vale no próximo login."
      tamanho="sm"
      acoes={
        trocada ? (
          <Button variante="primaria" onClick={fechar}>
            Pronto
          </Button>
        ) : (
          <>
            <Button variante="fantasma" onClick={fechar}>
              Cancelar
            </Button>
            <Button variante="primaria" carregando={salvando} onClick={() => void salvar()}>
              Alterar senha
            </Button>
          </>
        )
      }
    >
      {trocada ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
          Senha alterada. Use a nova no próximo login.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Field
            rotulo="Senha atual"
            type="password"
            autoComplete="current-password"
            value={senhaAtual}
            onChange={(e) => setSenhaAtual(e.target.value)}
          />
          <Field
            rotulo="Nova senha"
            type="password"
            autoComplete="new-password"
            value={novaSenha}
            onChange={(e) => setNovaSenha(e.target.value)}
            dica="Pelo menos 8 caracteres."
          />
          <Field
            rotulo="Confirmar nova senha"
            type="password"
            autoComplete="new-password"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            erro={erro ?? undefined}
          />
        </div>
      )}
    </Modal>
  );
}
