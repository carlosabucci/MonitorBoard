import { Controller, Get, Headers, MessageEvent, Sse } from '@nestjs/common';
import { ApiHeader, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Observable, interval, merge, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { Auth, CurrentUser } from '../../shared/decorators';
import type { RoleName } from '../../shared/types/role.types';
import { EventsBusService } from './events.service';

/** Batida de 25 s: proxy derruba conexão ociosa entre 30 e 60 s. */
export const PING_MS = 25_000;

/** Quanto o cliente espera antes de reconectar, quando ele não escolhe o próprio backoff. */
export const RETRY_MS = 3_000;

/**
 * Stream de eventos em tempo real (SSE).
 *
 * A autenticação é a mesma das outras rotas — `Authorization: Bearer` —, e não
 * `?token=` na query: token de 15 minutos na URL acaba em log de proxy, em
 * histórico e no nosso próprio log de requisição. O `EventSource` do navegador
 * não manda cabeçalho, então quem consome é o cliente por `fetch` +
 * `ReadableStream` do `packages/api-client` (ADR 0016, #861).
 *
 * Cada conexão recebe só o que o cargo dela pode ver: o filtro é do servidor
 * (`EventsBusService.assinar`), nunca do app.
 */
@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(private readonly bus: EventsBusService) {}

  @Get()
  @Auth()
  @Sse()
  @ApiOperation({
    summary: 'Stream de eventos em tempo real (SSE)',
    description:
      'Uma conexão por app. Cada frame é um evento de mudança (tasks.changed, messages.changed, ' +
      'notifications.changed, calendar.changed, finance.changed, user.changed) ou um ping de 25 s. ' +
      'Reconexão com `Last-Event-ID` recebe o que perdeu.',
  })
  @ApiHeader({
    name: 'Last-Event-ID',
    required: false,
    description: 'Último `id:` recebido. O servidor reenvia do próximo em diante (até 500 frames).',
  })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({
    description: 'Fluxo SSE: `id:`, `event:` e um JSON em `data:`.',
    content: { 'text/event-stream': { schema: { type: 'string' } } },
  })
  stream(
    @CurrentUser('id') usuarioId: string,
    @CurrentUser('roleName') cargo: RoleName,
    @Headers('last-event-id') ultimoIdBruto?: string,
  ): Observable<MessageEvent> {
    const ultimoId = Number(ultimoIdBruto);

    const eventos = this.bus
      .assinar(
        { usuarioId, cargo },
        Number.isFinite(ultimoId) && ultimoId >= 0 ? ultimoId : undefined,
      )
      .pipe(
        map(
          (evento): MessageEvent => ({
            id: String(evento.seq),
            type: evento.type,
            data: { v: evento.v, type: evento.type, at: evento.at, ids: evento.ids },
          }),
        ),
      );

    const pulso = interval(PING_MS).pipe(
      map(
        (): MessageEvent => ({
          type: 'ping',
          data: { v: 1, type: 'ping', at: new Date().toISOString(), ids: [] },
        }),
      ),
    );

    // O primeiro frame leva o `retry:`: é a única hora em que o navegador lê esse campo.
    const abertura: MessageEvent = { retry: RETRY_MS, type: 'ping', data: { v: 1, type: 'ping', at: new Date().toISOString(), ids: [] } };

    return merge(of(abertura), eventos, pulso);
  }
}
