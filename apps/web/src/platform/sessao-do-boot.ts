/**
 * A sessão no boot do app (#1001).
 *
 * Quem abre a sessão é esta função, e não um estado que nasce aberto: sem
 * token, `restaurar` devolve `null` e o app fica na tela de entrada, que é
 * onde quem não entrou tem que estar. Ficava aqui, e não dentro do `App`,
 * porque o boot tem três desfechos (demonstração, sessão restaurada e falha) e
 * eles precisam de teste sem montar o app inteiro.
 *
 * Genérica no usuário de propósito: o `platform/` não conhece o formato da API.
 */
export type OpcoesDoBoot<Usuario> = {
  /** Modo de demonstração: ninguém digita senha. */
  demo: boolean;
  /** Entra na conta de demonstração; erro aqui não impede o resto do boot. */
  entrarNaDemo: () => Promise<unknown>;
  /** Devolve a pessoa da sessão guardada, ou `null` quando não há. */
  restaurar: () => Promise<Usuario | null>;
};

export async function sessaoDoBoot<Usuario>({
  demo,
  entrarNaDemo,
  restaurar,
}: OpcoesDoBoot<Usuario>): Promise<Usuario | null> {
  if (demo) {
    // A demonstração é um atalho, não uma condição: se o login de demonstração
    // falhar, o restore ainda decide — e o app não fica preso no splash.
    try {
      await entrarNaDemo();
    } catch {
      /* segue para o restore */
    }
  }

  try {
    return await restaurar();
  } catch {
    // Falha inesperada ao restaurar não pode segurar o app no splash: sem
    // sessão confirmada, a tela de entrada é a resposta certa.
    return null;
  }
}
