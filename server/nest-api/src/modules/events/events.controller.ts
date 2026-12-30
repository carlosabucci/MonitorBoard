import {
  Controller, Get, Query, Sse, UnauthorizedException,
  MessageEvent,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiQuery, ApiTags, ApiOkResponse, ApiProduces } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { EventsBusService } from './events.service';
import { Public } from '../../shared/decorators';

/**
 * SSE endpoint.
 *
 * EventSource (browser) cannot send custom headers, so the JWT is passed
 * as ?token= query param.  We verify it manually here (not via the global
 * JwtAuthGuard) and mark the route @Public() to skip the guard.
 *
 * Usage from the client:
 *   const es = new EventSource(`/api/v1/events?token=${accessToken}`);
 */
@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(
    private readonly bus: EventsBusService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  @Sse()
  @ApiOperation({ summary: 'Stream de eventos em tempo real (SSE)' })
  @ApiQuery({ name: 'token', required: true, description: 'JWT access token' })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({ description: 'Fluxo SSE: cada evento é um JSON em `data:`.', content: { 'text/event-stream': { schema: { type: 'string' } } } })
  stream(@Query('token') token: string): Observable<MessageEvent> {
    if (!token) throw new UnauthorizedException('Token obrigatório');

    try {
      const payload: any = this.jwt.verify(token, {
        secret:   this.config.getOrThrow('JWT_SECRET'),
        issuer:   this.config.get('APP_NAME', 'Inserth'),
        audience: 'inserth-client',
      });
      if (payload.step === '2fa') throw new Error('token 2fa inválido');
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado');
    }

    return this.bus.stream$.pipe(
      map(event => ({ data: JSON.stringify(event) } as MessageEvent)),
    );
  }
}
