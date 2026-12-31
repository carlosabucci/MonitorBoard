import { Injectable, Logger } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { hasPermission } from '../../shared/constants/permissions';
import type { Permission, RoleName } from '../../shared/types/role.types';

/**
 * Quem pode ver uma mudança.
 *
 * Este é dado de **roteamento do servidor** e não vai no fio: mandar a audiência
 * no frame entregaria id de gente para quem não devia ver nem o id. O filtro é
 * aplicado na hora de escrever o frame de cada conexão.
 *
 * Critérios são OU: basta um casar. `todos` é a sessão autenticada inteira.
 */
export interface Escopo {
  usuarios?: string[];
  cargos?: RoleName[];
  permissoes?: Permission[];
  todos?: boolean;
}

/** Quem está do outro lado da conexão, do ponto de vista do filtro. */
export interface Assinante {
  usuarioId: string;
  cargo: RoleName;
}

/** O que a conexão recebe. `seq` é o `id:` do frame e o que o `Last-Event-ID` devolve. */
export interface EventoDoCliente {
  v: 1;
  type: string;
  at: string;
  ids: string[];
  seq: number;
}

interface Quadro extends EventoDoCliente {
  escopo: Escopo;
}

/** Quantos frames ficam no histórico para o replay do `Last-Event-ID`. */
export const TAMANHO_DO_HISTORICO = 500;

/**
 * Barramento de eventos do processo.
 *
 * O histórico existe para o `Last-Event-ID`: numa reconexão curta o cliente
 * recebe o que perdeu em vez de refazer todas as buscas. Ele é do processo, não
 * do cluster — com 2+ instâncias o cliente pode perder frame emitido na outra,
 * e é por isso que a reconexão também ressincroniza (ADR 0016). Redis pub/sub é
 * o passo seguinte, quando houver mais de uma instância.
 */
@Injectable()
export class EventsBusService {
  private readonly logger = new Logger(EventsBusService.name);
  private readonly barramento = new Subject<Quadro>();
  private readonly historico: Quadro[] = [];
  private seq = 0;

  /**
   * Publica uma mudança para quem pode vê-la.
   *
   * **Sem escopo não há entrega**: emitir sem dizer quem vê é o caminho mais
   * curto para vazar tarefa e mensagem entre cargos, então o evento é descartado
   * e o erro fica no log em vez de virar broadcast silencioso. O descarte não
   * derruba a escrita que o chamou: perder a notificação é menos grave que
   * perder a tarefa.
   *
   * @returns `true` quando o evento entrou no barramento.
   */
  emit(type: string, escopo: Escopo, ids: string[] = []): boolean {
    if (!this.temAlguem(escopo)) {
      this.logger.error(
        `evento "${type}" sem escopo (usuarios/cargos/permissoes/todos): descartado para não virar broadcast`,
      );
      return false;
    }

    const quadro: Quadro = {
      v: 1,
      type,
      at: new Date().toISOString(),
      ids,
      seq: ++this.seq,
      escopo,
    };

    this.historico.push(quadro);
    if (this.historico.length > TAMANHO_DO_HISTORICO) this.historico.shift();

    this.barramento.next(quadro);
    return true;
  }

  /**
   * O stream de uma conexão: o replay do que ela perdeu e depois o ao vivo.
   *
   * O replay e a assinatura acontecem no mesmo bloco síncrono, então não há
   * janela para um evento entrar entre um e outro.
   */
  assinar(assinante: Assinante, ultimoId?: number): Observable<EventoDoCliente> {
    return new Observable<EventoDoCliente>((observador) => {
      if (ultimoId !== undefined) {
        for (const quadro of this.historico) {
          if (quadro.seq > ultimoId && this.podeVer(quadro.escopo, assinante)) {
            observador.next(this.paraOCliente(quadro));
          }
        }
      }

      const assinatura = this.barramento.subscribe((quadro) => {
        if (this.podeVer(quadro.escopo, assinante)) observador.next(this.paraOCliente(quadro));
      });

      return () => assinatura.unsubscribe();
    });
  }

  /** Um evento sem nenhum critério de audiência não é entregue a ninguém. */
  private temAlguem(escopo: Escopo | undefined): escopo is Escopo {
    if (!escopo) return false;
    return Boolean(
      escopo.todos ||
        escopo.usuarios?.length ||
        escopo.cargos?.length ||
        escopo.permissoes?.length,
    );
  }

  private podeVer(escopo: Escopo, assinante: Assinante): boolean {
    if (escopo.todos) return true;
    if (escopo.usuarios?.includes(assinante.usuarioId)) return true;
    if (escopo.cargos?.includes(assinante.cargo)) return true;
    if (escopo.permissoes?.some((p) => hasPermission(assinante.cargo, p))) return true;
    return false;
  }

  private paraOCliente({ v, type, at, ids, seq }: Quadro): EventoDoCliente {
    return { v, type, at, ids, seq };
  }
}
