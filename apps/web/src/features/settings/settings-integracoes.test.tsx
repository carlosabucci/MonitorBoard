/**
 * Integrações, privacidade e cobrança em Configurações (#790).
 *
 * Segunda de duas levas na tela. A primeira cobriu Aparência e idioma; esta
 * cobre os canais (que abrem e fecham um por vez, com o interruptor de escrita
 * dentro do painel), os dois interruptores de privacidade que entram no que o
 * Salvar entrega, a exportação de dados e a seção de cobrança, que nasce sem
 * backend.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./settings-page";

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

const CANAIS = [
  {
    id: "github",
    nome: "GitHub",
    conectado: true,
    descricao: "Os repositórios ficam ligados aos projetos.",
    conta: "Conectado como ana",
  },
  {
    id: "slack",
    nome: "Slack",
    conectado: false,
    descricao: "Mensagens dos canais entram no inbox.",
  },
];

function montar(props: Partial<Parameters<typeof SettingsPage>[0]> = {}) {
  return renderTela(<SettingsPage integracoes={CANAIS} {...props} />);
}

async function abrirSecao(rotulo: string) {
  await userEvent.click(screen.getByRole("button", { name: rotulo }));
}

async function abrirCanal(nome: string) {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(nome) }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Configurações — Integrações", () => {
  it("a seção diz que a conexão é de demonstração", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.integracoes"));

    expect(
      screen.getByText(
        `${texto("preferencias.integracoes.nota")} · ${texto("preferencias.integracoes.demo")}`,
      ),
    ).toBeInTheDocument();
  });

  it("o interruptor de inscrever nos canais alterna", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.integracoes"));

    const interruptor = screen.getByRole("switch", {
      name: texto("preferencias.integracoes.inscrever"),
    });
    const antes = interruptor.getAttribute("aria-checked");
    await userEvent.click(interruptor);

    expect(interruptor.getAttribute("aria-checked")).not.toBe(antes);
  });

  it("o canal conectado já nasce aberto, e clicar nele fecha", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.integracoes"));

    // O mockup abre com o GitHub aberto e o resto fechado.
    expect(screen.getByRole("button", { name: /GitHub/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Os repositórios ficam ligados aos projetos.")).toBeInTheDocument();

    await abrirCanal("GitHub");
    expect(screen.getByRole("button", { name: /GitHub/ })).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByText("Os repositórios ficam ligados aos projetos."),
    ).not.toBeInTheDocument();
  });

  it("abrir um canal fecha o outro", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.integracoes"));

    await abrirCanal("Slack");

    expect(screen.getByRole("button", { name: /GitHub/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: /Slack/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByText("Os repositórios ficam ligados aos projetos.")).not.toBeInTheDocument();
  });

  it("o botão do painel diz Gerenciar no canal conectado e Conectar no desconectado", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.integracoes"));

    // O GitHub nasce aberto e conectado.
    expect(
      screen.getByRole("button", { name: texto("preferencias.integracoes.gerenciar") }),
    ).toBeInTheDocument();

    await abrirCanal("Slack");
    expect(
      screen.getByRole("button", { name: texto("preferencias.integracoes.conectar") }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: texto("preferencias.integracoes.gerenciar") }),
    ).not.toBeInTheDocument();
  });

  it("o botão do canal entrega o id de quem foi aberto", async () => {
    const aoGerenciarIntegracao = vi.fn();
    montar({ aoGerenciarIntegracao });
    await abrirSecao(texto("preferencias.secao.integracoes"));

    await abrirCanal("Slack");
    await userEvent.click(
      screen.getByRole("button", { name: texto("preferencias.integracoes.conectar") }),
    );

    expect(aoGerenciarIntegracao).toHaveBeenCalledWith("slack");
  });

  it("o acesso de escrita alterna dentro do painel do canal", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.integracoes"));

    // O interruptor vive dentro de um `<label>` com o mesmo texto, então o nome
    // acessível repete a frase: casa por regex.
    const escrita = screen.getByRole("switch", { name: /Acesso de leitura e escrita/ });
    const antes = escrita.getAttribute("aria-checked");
    await userEvent.click(escrita);

    expect(escrita.getAttribute("aria-checked")).not.toBe(antes);
  });
});

describe("Configurações — privacidade", () => {
  it("compartilhar dados e analytics entram no que o Salvar entrega", async () => {
    const aoSalvar = vi.fn().mockResolvedValue(undefined);
    montar({ aoSalvar });
    await abrirSecao(texto("preferencias.secao.seguranca"));

    const compartilhar = screen.getByRole("switch", {
      name: texto("preferencias.privacidade.compartilhar"),
    });
    const analytics = screen.getByRole("switch", { name: texto("preferencias.privacidade.analytics") });
    await userEvent.click(compartilhar);
    await userEvent.click(analytics);

    await userEvent.click(
      screen.getByRole("button", { name: texto("preferencias.salvarAlteracoes") }),
    );

    expect(aoSalvar.mock.calls[0][0]).toMatchObject({
      compartilharDados: true,
      analytics: false,
    });
  });

  it("exportar meus dados chama quem a tela recebeu", async () => {
    const aoExportar = vi.fn();
    montar({ aoExportar });
    await abrirSecao(texto("preferencias.secao.seguranca"));

    await userEvent.click(
      screen.getByRole("button", { name: texto("preferencias.privacidade.exportarAcao") }),
    );

    expect(aoExportar).toHaveBeenCalledTimes(1);
  });
});

describe("Configurações — cobrança", () => {
  it("o plano é o grátis e as faturas nascem desligadas, dizendo por quê", async () => {
    montar();
    await abrirSecao(texto("preferencias.cobranca.titulo"));

    expect(screen.getByText(texto("preferencias.cobranca.gratis"))).toBeInTheDocument();
    const faturas = screen.getByRole("button", {
      name: texto("preferencias.cobranca.verFaturas"),
    });
    expect(faturas).toBeDisabled();
    expect(faturas).toHaveAttribute("title", texto("preferencias.cobranca.semBackend"));
  });
});
