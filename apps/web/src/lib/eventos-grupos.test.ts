import { describe, expect, test } from "vitest";
import { gruposDoEvento } from "./eventos-grupos";

/**
 * O mapa evento → grupos (ADR 0016).
 *
 * É a regra que decide o que a tela rebusca quando chega um evento. Errar para
 * menos deixa dado velho; errar para mais é o poll de 8 s de novo.
 */
describe("gruposDoEvento", () => {
  test("tarefa invalida lista, contadores e atividade", () => {
    expect(gruposDoEvento("tasks.changed")).toEqual(["tasks", "stats", "activity"]);
  });

  test("notificação invalida a central e o contador", () => {
    expect(gruposDoEvento("notifications.changed")).toEqual(["notifications", "stats"]);
  });

  test("mensagem, agenda e financeiro mexem no contador", () => {
    // Mensagem nova também muda a lista da caixa de entrada, que agora carrega
    // na visita da página em vez de no login.
    expect(gruposDoEvento("messages.changed")).toEqual(["stats", "inbox"]);
    expect(gruposDoEvento("calendar.changed")).toEqual(["stats"]);
    expect(gruposDoEvento("finance.changed")).toEqual(["stats"]);
  });

  test("pessoa invalida a sessão e a equipe", () => {
    expect(gruposDoEvento("user.changed")).toEqual(["user", "team"]);
  });

  test("tipo desconhecido não invalida nada", () => {
    expect(gruposDoEvento("qualquer.coisa")).toEqual([]);
    expect(gruposDoEvento("")).toEqual([]);
  });
});
