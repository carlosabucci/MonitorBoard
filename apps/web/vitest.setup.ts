import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { ReadableStream, TransformStream, WritableStream } from "node:stream/web";

// O pool `vmThreads` não põe os Web Streams do Node no sandbox, e o MSW usa
// `WritableStream` já no import: sem isto, todo teste que importa `msw` quebra
// com "WritableStream is not defined" (eram 5 arquivos).
const globais = globalThis as unknown as Record<string, unknown>;
globais.ReadableStream ??= ReadableStream;
globais.WritableStream ??= WritableStream;
globais.TransformStream ??= TransformStream;

// O jsdom não implementa canvas: cada gráfico da tela chamava `getContext` e o
// jsdom imprimia "Not implemented: HTMLCanvasElement's getContext()" — ~12
// linhas por run, no meio de erros de verdade. O retorno continua `null` (é o
// que o jsdom devolve depois de reclamar), então nada muda para quem desenha:
// some só o aviso.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

// Sem isso o DOM de um teste vaza para o seguinte e o `getByRole` acha dois nós.
afterEach(() => cleanup());
