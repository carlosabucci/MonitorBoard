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

// Sem isso o DOM de um teste vaza para o seguinte e o `getByRole` acha dois nós.
afterEach(() => cleanup());
