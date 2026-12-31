/**
 * O silêncio das notificações do sistema é a única preferência de
 * Configurações que mora no computador, não na conta: quem liga aqui espera
 * que a próxima notificação nativa não apareça. Este teste prende o fio entre
 * o interruptor da tela e a preferência que `notificacao.ts` consulta.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { CHAVE_SILENCIO } from "../../platform/preferencias-locais";
import { SettingsPage } from "./settings-page";

const ROTULO = "Silenciar as notificações do sistema";

async function abrirNotificacoes() {
  render(<SettingsPage />);
  await userEvent.click(screen.getByRole("button", { name: "Notificações" }));
}

describe("Configurações › Notificações: silêncio", () => {
  beforeEach(() => localStorage.clear());

  it("nasce desligado e liga no clique, gravando a preferência", async () => {
    await abrirNotificacoes();

    const interruptor = screen.getByRole("switch", { name: ROTULO });
    expect(interruptor).toHaveAttribute("aria-checked", "false");

    await userEvent.click(interruptor);

    expect(interruptor).toHaveAttribute("aria-checked", "true");
    expect(localStorage.getItem(CHAVE_SILENCIO)).toBe("1");
  });

  it("abre ligado quando a preferência já estava gravada", async () => {
    localStorage.setItem(CHAVE_SILENCIO, "1");
    await abrirNotificacoes();

    expect(screen.getByRole("switch", { name: ROTULO })).toHaveAttribute("aria-checked", "true");
  });

  it("desligar de novo grava a preferência como desligada", async () => {
    localStorage.setItem(CHAVE_SILENCIO, "1");
    await abrirNotificacoes();

    await userEvent.click(screen.getByRole("switch", { name: ROTULO }));

    expect(localStorage.getItem(CHAVE_SILENCIO)).toBe("0");
  });
});
