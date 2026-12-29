import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextData {
  requestId: string;
}

/**
 * Contexto por requisição (#192): hoje guarda o `requestId`, e é por ele que uma linha de log de
 * qualquer camada — controller, service, filtro de exceção — se amarra à requisição que a gerou.
 *
 * `AsyncLocalStorage` em vez de repassar o id de função em função: o id não é regra de negócio, e
 * passá-lo adiante em cada assinatura sujaria toda a API para servir ao log.
 */
const storage = new AsyncLocalStorage<RequestContextData>();

export function runWithRequestId<T>(requestId: string, dentro: () => T): T {
  return storage.run({ requestId }, dentro);
}

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}
