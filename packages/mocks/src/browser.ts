/**
 * Worker de MSW para o app em desenvolvimento.
 *
 * Sobe só quando `VITE_MOCKS=1` (script `npm run dev:mock`): em dev normal o app
 * fala com a API de verdade pelo proxy do Vite, e ligar o mock por padrão
 * esconderia uma quebra de integração.
 */
import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

export const worker = setupWorker(...handlers);
