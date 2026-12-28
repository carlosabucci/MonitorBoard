/**
 * O hook é a metade JavaScript da regra de movimento reduzido. Em jsdom não
 * existe `prefers-reduced-motion` de verdade: aqui `matchMedia` é um dublê, e o
 * que se testa é o contrato do hook — ler a preferência no primeiro render e
 * acompanhar a mudança ao vivo.
 */
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useReducedMotion } from "./useReducedMotion";

type Ouvinte = (evento: MediaQueryListEvent) => void;

function instalarMatchMedia(inicial: boolean) {
  const ouvintes = new Set<Ouvinte>();
  const consulta = {
    matches: inicial,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: (...args: unknown[]) => {
      ouvintes.add(args[1] as Ouvinte);
    },
    removeEventListener: (...args: unknown[]) => {
      ouvintes.delete(args[1] as Ouvinte);
    },
    addListener: (ouvinte: Ouvinte) => ouvintes.add(ouvinte),
    removeListener: (ouvinte: Ouvinte) => ouvintes.delete(ouvinte),
    dispatchEvent: () => true,
  };
  window.matchMedia = vi.fn(() => consulta) as unknown as typeof window.matchMedia;
  return {
    consulta,
    mudarPara: (valor: boolean) => {
      consulta.matches = valor;
      for (const ouvinte of ouvintes) ouvinte({ matches: valor } as MediaQueryListEvent);
    },
    ouvintes,
  };
}

function Sonda() {
  return <span>{useReducedMotion() ? "reduzido" : "normal"}</span>;
}

afterEach(() => {
  // `restoreMocks` do vitest não alcança atribuição direta em `window`.
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe("useReducedMotion", () => {
  it("lê a preferência já no primeiro render, sem passar por 'normal'", () => {
    instalarMatchMedia(true);
    render(<Sonda />);
    expect(screen.getByText("reduzido")).toBeInTheDocument();
  });

  it("sem a preferência ativa, responde falso", () => {
    instalarMatchMedia(false);
    render(<Sonda />);
    expect(screen.getByText("normal")).toBeInTheDocument();
  });

  it("acompanha a mudança da preferência com a tela montada", () => {
    const media = instalarMatchMedia(false);
    render(<Sonda />);
    expect(screen.getByText("normal")).toBeInTheDocument();
    act(() => media.mudarPara(true));
    expect(screen.getByText("reduzido")).toBeInTheDocument();
    act(() => media.mudarPara(false));
    expect(screen.getByText("normal")).toBeInTheDocument();
  });

  it("solta o ouvinte ao desmontar", () => {
    const media = instalarMatchMedia(false);
    const { unmount } = render(<Sonda />);
    expect(media.ouvintes.size).toBe(1);
    unmount();
    expect(media.ouvintes.size).toBe(0);
  });

  it("sem matchMedia no ambiente, assume falso em vez de quebrar", () => {
    delete (window as { matchMedia?: unknown }).matchMedia;
    render(<Sonda />);
    expect(screen.getByText("normal")).toBeInTheDocument();
  });
});
