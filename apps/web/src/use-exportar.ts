import { useToast } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { exportarArquivo, type ColunaCsv } from "./csv";

/**
 * Um caminho só para exportar o que está na tela.
 *
 * A tela declara as colunas e a lista já filtrada; este hook cuida do resto:
 * salva pelo caminho certo (arquivo baixado no navegador, diálogo do sistema no
 * app empacotado), avisa quando deu certo e avisa diferente quando falhou.
 * Antes cada tela repetia a guarda de ambiente e o toast, e a guarda vivia em
 * treze cópias.
 */
export function useExportarCsv() {
  const { show } = useToast();

  return async function exportar<T>(
    tela: string,
    colunas: ColunaCsv<T>[],
    linhas: T[],
    /** `nome` quando a tela tem convenção própria de nome de arquivo. */
    opcoes?: { nome?: string },
  ): Promise<void> {
    try {
      const caminho = await exportarArquivo(tela, colunas, linhas, new Date(), opcoes?.nome);
      // `null` é cancelamento no diálogo do sistema: silêncio é a resposta certa.
      if (caminho) {
        // Só o nome do arquivo: o caminho inteiro no toast não cabe nem ajuda.
        const arquivo = caminho.split(/[\\/]/).pop() ?? caminho;
        show({ title: texto("exportar.feito", undefined, { arquivo }) });
      }
    } catch {
      show({ title: texto("exportar.falhou"), tone: "danger" });
    }
  };
}
