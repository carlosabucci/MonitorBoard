import { afterEach, describe, expect, it, vi } from "vitest";
import { mocksAtivos } from "./mocks";

/**
 * `VITE_MOCKS` é string no `import.meta.env`: o bug que esta função evita é
 * `Boolean("0") === true`, que ligava a demonstração com `VITE_MOCKS=0`.
 */
describe("mocksAtivos", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("liga só com o valor exato 1", () => {
    vi.stubEnv("VITE_MOCKS", "1");
    expect(mocksAtivos()).toBe(true);
  });

  it("não liga com 0, string vazia nem valor ausente", () => {
    vi.stubEnv("VITE_MOCKS", "0");
    expect(mocksAtivos()).toBe(false);

    vi.stubEnv("VITE_MOCKS", "");
    expect(mocksAtivos()).toBe(false);

    vi.stubEnv("VITE_MOCKS", undefined);
    expect(mocksAtivos()).toBe(false);
  });

  it("não liga com 'true', que é o engano comum", () => {
    vi.stubEnv("VITE_MOCKS", "true");
    expect(mocksAtivos()).toBe(false);
  });
});
