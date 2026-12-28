/** Servidor de MSW para teste em Node (vitest): mesma resposta do navegador. */
import { setupServer } from "msw/node";
import { handlers } from "./handlers";

export const server = setupServer(...handlers);
