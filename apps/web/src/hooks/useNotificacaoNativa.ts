import { useEffect, useRef } from "react";
import type { Notification } from "../api-esquemas";
import { avisar } from "../platform/notificacao";
import {
  avisoDaNotificacao,
  notificacoesParaAvisar,
  type Destino,
} from "../platform/notificacao-eventos";

/**
 * Leva a notificação da central para o sistema operacional (#867, fatia 2).
 *
 * A central só existe para quem está com a janela aberta. Um prazo que vence às
 * 18h, ou uma tarefa atribuída enquanto o app está em segundo plano, precisa
 * chegar ao sistema — e o clique tem que abrir a tela do assunto.
 *
 * Cada notificação é avisada **uma vez**: o `Set` de ids já avisados vive num
 * ref, então o polling de 8 s do `useAutoSync` não repete o aviso a cada volta.
 */
export function useNotificacaoNativa(
  notificacoes: Notification[],
  aoIrPara: (destino: Destino) => void,
): void {
  const jaAvisadas = useRef<Set<string>>(new Set());
  const irPara = useRef(aoIrPara);
  irPara.current = aoIrPara;

  useEffect(() => {
    const novas = notificacoesParaAvisar(notificacoes, jaAvisadas.current);
    for (const notificacao of novas) {
      // Marca antes de enviar: se o envio falhar, não vale tentar de novo a cada
      // ciclo — a central continua mostrando a notificação de qualquer jeito.
      jaAvisadas.current.add(notificacao.id);
      const aviso = avisoDaNotificacao(notificacao);
      if (!aviso) continue;
      void avisar({
        titulo: aviso.titulo,
        corpo: aviso.corpo,
        aoClicar: () => irPara.current(aviso.destino),
      });
    }
  }, [notificacoes]);
}
