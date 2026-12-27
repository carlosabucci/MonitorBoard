import { Injectable } from '@nestjs/common';
import { Subject, Observable } from 'rxjs';

export interface ServerEvent {
  type: string;
  data: Record<string, any>;
}

/**
 * Global event bus — inject this service anywhere to emit real-time events.
 * The SSE controller subscribes to the stream and pushes to all connected clients.
 */
@Injectable()
export class EventsBusService {
  private readonly _bus = new Subject<ServerEvent>();

  get stream$(): Observable<ServerEvent> {
    return this._bus.asObservable();
  }

  emit(type: string, data: Record<string, any> = {}): void {
    this._bus.next({ type, data });
  }
}
