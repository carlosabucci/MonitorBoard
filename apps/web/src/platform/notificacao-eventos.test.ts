import { describe, expect, it } from "vitest";
import {
  avisoDaNotificacao,
  destinoDaNotificacao,
  notificacoesParaAvisar,
  type Destino,
} from "./notificacao-eventos";
import type { Notification } from "../api-esquemas";

function notificacao(extra: Partial<Notification> = {}): Notification {
  return {
    id: "n1",
    icon: "check",
    iconBg: "#eee",
    iconColor: "#111",
    title: "Pedro revisou seu PR",
    body: "A revisão tem dois comentários.",
    time: "agora",
    isNew: true,
    ...extra,
  };
}

describe("destino do clique (#867)", () => {
  it("usa o link exato quando a API manda", () => {
    expect(destinoDaNotificacao({ link: "/projetos" })).toBe<Destino>("projects");
    expect(destinoDaNotificacao({ link: "/calendario" })).toBe<Destino>("calendar");
  });

  it("link com id no fim cai na tela da raiz", () => {
    expect(destinoDaNotificacao({ link: "/tarefas/123" })).toBe<Destino>("todo");
    expect(destinoDaNotificacao({ link: "/projetos/9" })).toBe<Destino>("projects");
  });

  it("link com barra no fim continua valendo", () => {
    expect(destinoDaNotificacao({ link: "/feedback/" })).toBe<Destino>("feedback");
  });

  it("sem link, o tipo decide", () => {
    expect(destinoDaNotificacao({ type: "task" })).toBe<Destino>("todo");
    expect(destinoDaNotificacao({ type: "mention" })).toBe<Destino>("feedback");
    expect(destinoDaNotificacao({ type: "message" })).toBe<Destino>("inbox");
    expect(destinoDaNotificacao({ type: "calendar" })).toBe<Destino>("calendar");
  });

  it("tipo desconhecido ou ausente abre a central, nunca uma tela errada", () => {
    expect(destinoDaNotificacao({ type: "coisa-nova" })).toBe<Destino>("notifications");
    expect(destinoDaNotificacao({})).toBe<Destino>("notifications");
    expect(destinoDaNotificacao({ link: "/rota-que-nao-existe" })).toBe<Destino>("notifications");
  });

  it("o link ganha do tipo quando os dois existem", () => {
    expect(destinoDaNotificacao({ type: "task", link: "/calendario" })).toBe<Destino>("calendar");
  });
});

describe("aviso a partir da notificação", () => {
  it("leva título, corpo e destino", () => {
    expect(avisoDaNotificacao(notificacao({ type: "project", link: "/projetos" }))).toEqual({
      titulo: "Pedro revisou seu PR",
      corpo: "A revisão tem dois comentários.",
      destino: "projects",
    });
  });

  it("notificação sem título não vira aviso", () => {
    expect(avisoDaNotificacao(notificacao({ title: "   " }))).toBeNull();
  });

  it("corpo vazio não impede o aviso", () => {
    expect(avisoDaNotificacao(notificacao({ body: "" }))?.corpo).toBe("");
  });
});

describe("quais merecem aviso nativo", () => {
  it("só as novas que ainda não foram avisadas", () => {
    const lista = [
      notificacao({ id: "a", isNew: true }),
      notificacao({ id: "b", isNew: false }),
      notificacao({ id: "c", isNew: true }),
    ];
    const avisar = notificacoesParaAvisar(lista, new Set(["c"]));
    expect(avisar.map((n) => n.id)).toEqual(["a"]);
  });

  it("não repete o aviso da mesma notificação em ciclos seguintes", () => {
    const lista = [notificacao({ id: "a", isNew: true })];
    const jaAvisadas = new Set<string>();
    const primeira = notificacoesParaAvisar(lista, jaAvisadas);
    for (const n of primeira) jaAvisadas.add(n.id);
    expect(notificacoesParaAvisar(lista, jaAvisadas)).toEqual([]);
  });

  it("notificação sem título não entra na fila de aviso", () => {
    const lista = [notificacao({ id: "a", title: "", isNew: true })];
    expect(notificacoesParaAvisar(lista, new Set())).toEqual([]);
  });
});
