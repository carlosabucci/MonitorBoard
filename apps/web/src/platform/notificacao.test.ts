import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  avisar,
  esquecerPermissao,
  garantirPermissao,
  registrarPlugin,
} from "./notificacao";
import { CHAVE_SILENCIO, guardarSilencio } from "./preferencias-locais";

function pluginFalso(opcoes: {
  concedida?: boolean;
  pedido?: "granted" | "denied" | "default";
  falha?: boolean;
} = {}) {
  const enviadas: { title: string; body: string }[] = [];
  return {
    enviadas,
    plugin: {
      isPermissionGranted: vi.fn(async () => opcoes.concedida ?? false),
      requestPermission: vi.fn(async () => opcoes.pedido ?? "granted"),
      sendNotification: vi.fn((n: { title: string; body: string }) => {
        if (opcoes.falha) throw new Error("sem serviço de notificação");
        enviadas.push(n);
      }),
    },
  };
}

beforeEach(() => {
  esquecerPermissao();
  registrarPlugin(undefined);
  localStorage.clear();
});

describe("notificação nativa", () => {
  it("fora do casco não faz nada e não quebra", async () => {
    expect(await garantirPermissao()).toBe("indisponivel");
    expect(await avisar({ titulo: "Prazo", corpo: "vence hoje" })).toBe("indisponivel");
  });

  it("pede a permissão uma vez e memoriza", async () => {
    const { plugin } = pluginFalso({ pedido: "granted" });
    registrarPlugin(plugin);
    expect(await garantirPermissao()).toBe("concedida");
    expect(await garantirPermissao()).toBe("concedida");
    expect(plugin.requestPermission).toHaveBeenCalledTimes(1);
  });

  it("permissão negada não é erro: devolve 'negada' e não envia", async () => {
    const { plugin, enviadas } = pluginFalso({ pedido: "denied" });
    registrarPlugin(plugin);
    expect(await avisar({ titulo: "Prazo", corpo: "vence hoje" })).toBe("negada");
    expect(enviadas).toHaveLength(0);
  });

  it("com permissão, manda título e corpo", async () => {
    const { plugin, enviadas } = pluginFalso({ concedida: true });
    registrarPlugin(plugin);
    const aoClicar = vi.fn();
    expect(await avisar({ titulo: "Comunicado novo", corpo: "Reunião às 10h", aoClicar })).toBe("enviada");
    expect(enviadas).toEqual([{ title: "Comunicado novo", body: "Reunião às 10h" }]);
    // O clique é evento do sistema, não do envio: quem liga é a fatia 2.
    expect(aoClicar).not.toHaveBeenCalled();
  });

  it("modo silencioso segura a notificação do sistema", async () => {
    const { plugin, enviadas } = pluginFalso({ concedida: true });
    registrarPlugin(plugin);
    guardarSilencio(true);
    expect(localStorage.getItem(CHAVE_SILENCIO)).toBe("1");
    expect(await avisar({ titulo: "Tarefa atribuída", corpo: "para você" })).toBe("silenciada");
    expect(enviadas).toHaveLength(0);
  });

  it("plugin presente mas sem serviço de notificação não derruba o fluxo", async () => {
    const { plugin } = pluginFalso({ concedida: true, falha: true });
    registrarPlugin(plugin);
    expect(await avisar({ titulo: "Prazo", corpo: "vence hoje" })).toBe("indisponivel");
  });

  it("permissão que lança vira 'indisponivel', não exceção", async () => {
    registrarPlugin({
      isPermissionGranted: vi.fn(async () => {
        throw new Error("sem permissão de leitura");
      }),
      requestPermission: vi.fn(async () => "granted" as const),
      sendNotification: vi.fn(),
    });
    expect(await garantirPermissao()).toBe("indisponivel");
  });
});
