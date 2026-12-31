import { describe, expect, it } from "vitest";
import {
  esquemaEquipe,
  esquemaListaDeTarefas,
  esquemaNotificacoes,
  esquemaProjetos,
  esquemaProjetosDetalhados,
  esquemaResultadoLogin,
  esquemaTarefa,
} from "./api-esquemas";

const tarefa = { id: "t1", title: "Revisar o contrato" };

describe("esquema da tarefa (#836)", () => {
  it("aceita o mínimo que a API manda", () => {
    expect(esquemaTarefa.safeParse(tarefa).success).toBe(true);
  });

  it("aceita os campos opcionais nulos, que é como a API responde", () => {
    const completa = {
      ...tarefa,
      tag: null,
      dueDate: "2026-12-31",
      done: false,
      assignee: { id: "u1", name: "Ana", initials: "AN", avatarGradient: "x" },
      project: null,
    };
    expect(esquemaTarefa.safeParse(completa).success).toBe(true);
  });

  it("recusa tarefa sem id e diz qual campo faltou", () => {
    const resultado = esquemaTarefa.safeParse({ title: "Sem id" });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0]?.path).toEqual(["id"]);
    }
  });

  it("recusa tipo errado em vez de renderizar undefined", () => {
    expect(esquemaTarefa.safeParse({ id: "t1", title: 42 }).success).toBe(false);
  });

  it("a lista aceita as duas formas que a rota devolve", () => {
    expect(esquemaListaDeTarefas.safeParse([tarefa]).success).toBe(true);
    expect(esquemaListaDeTarefas.safeParse({ data: [tarefa] }).success).toBe(true);
    expect(esquemaListaDeTarefas.safeParse({ data: [{ title: "sem id" }] }).success).toBe(false);
  });
});

const notificacao = {
  id: "n1",
  icon: "bell",
  iconBg: "#eee",
  iconColor: "#333",
  title: "Nova tarefa",
  body: "Ana atribuiu uma tarefa a você",
  time: "há 2 min",
  isNew: true,
};

const membro = {
  id: "u1",
  name: "Ana Ribeiro",
  initials: "AR",
  role: "Designer",
  roleBg: "#eef",
  roleColor: "#33f",
  dept: "Produto",
  status: "online",
  avatarGradient: "g",
};

const projeto = {
  id: "p1",
  name: "Redesenho do site",
  color: "#0f7a4f",
  progress: 40,
  status: "ativo",
  deadline: null,
  team: ["u1"],
  teamFull: [{ id: "u1", name: "Ana", initials: "AR", avatarGradient: "g" }],
  taskCount: 12,
  statusBg: "#eef",
  statusColor: "#33f",
};

describe("esquemas das outras rotas (#836)", () => {
  it("lista de notificações válida e inválida", () => {
    expect(esquemaNotificacoes.safeParse([notificacao]).success).toBe(true);
    expect(esquemaNotificacoes.safeParse([{ ...notificacao, isNew: "sim" }]).success).toBe(false);
  });

  it("mantém o dia e o assunto que a demonstração manda (#notificações)", () => {
    // Sem `group` e `kind` no schema, o zod descartava os dois e a tela
    // agrupava tudo em "Hoje" — inclusive os itens que dizem "ontem".
    const [item] = esquemaNotificacoes.parse([{ ...notificacao, group: "ontem", kind: "mencao" }]);
    expect(item.group).toBe("ontem");
    expect(item.kind).toBe("mencao");
    // A API de produção não manda nenhum dos dois: continua valendo.
    const [semNada] = esquemaNotificacoes.parse([notificacao]);
    expect(semNada.group).toBeUndefined();
  });

  it("equipe: status fora do enum é recusado", () => {
    expect(esquemaEquipe.safeParse([membro]).success).toBe(true);
    expect(esquemaEquipe.safeParse([{ ...membro, status: "ocupado" }]).success).toBe(false);
  });

  it("projeto: prazo nulo é válido, campo obrigatório faltando não", () => {
    expect(esquemaProjetos.safeParse([projeto]).success).toBe(true);
    const semNome = { ...projeto } as Record<string, unknown>;
    delete semNome.name;
    expect(esquemaProjetos.safeParse([semNome]).success).toBe(false);
  });

  it("login: aceita sessão e aceita o pedido de 2FA, mas não um terceiro formato", () => {
    const sessao = {
      accessToken: "a",
      refreshToken: "r",
      user: { id: "u1", name: "Ana", email: "a@b.c", initials: "AR", dept: "Produto", roleName: "admin", avatarGradient: "g" },
    };
    expect(esquemaResultadoLogin.safeParse(sessao).success).toBe(true);
    expect(esquemaResultadoLogin.safeParse({ requires2FA: true, tempToken: "t" }).success).toBe(true);
    expect(esquemaResultadoLogin.safeParse({ accessToken: "a" }).success).toBe(false);
  });
});

describe("lista de projetos (#836)", () => {
  const projeto = {
    id: "p-001",
    name: "Redesign do app",
    color: "#6d5efc",
    progress: 82,
    team: ["AR"],
    owner: "Ana Ribeiro",
    deadline: "28 de dez.",
    status: "Em dia",
    teamFull: [{ id: "u-001", name: "Ana Ribeiro", initials: "AR", avatarGradient: "g" }],
    taskCount: 29,
    statusBg: "var(--blue-tint)",
    statusColor: "var(--blue)",
    tasks: { total: 29, done: 24, review: 2 },
    situation: "in_progress",
  };

  it("aceita a forma completa que a rota devolve", () => {
    expect(esquemaProjetos.safeParse([projeto]).success).toBe(true);
  });

  it("aceita projeto sem dono e sem prazo", () => {
    const { owner: _o, deadline: _d, ...semExtras } = projeto;
    expect(esquemaProjetos.safeParse([{ ...semExtras, deadline: null }]).success).toBe(true);
  });

  it("recusa projeto sem o time detalhado, que a API sempre manda", () => {
    const { teamFull: _t, ...semTime } = projeto;
    expect(esquemaProjetos.safeParse([semTime]).success).toBe(false);
  });

  it("recusa contagem com campo faltando", () => {
    expect(esquemaProjetos.safeParse([{ ...projeto, tasks: { done: 1 } }]).success).toBe(false);
  });

  /**
   * O defeito que a lista tinha: `description` era `optional`, e a API manda
   * `null` para projeto sem descrição. Um projeto vazio na lista derrubava a
   * resposta inteira — a tela de Projetos abria vazia por causa de um campo
   * que ninguém preencheu.
   */
  it("aceita projeto com descrição, situação e datas nulas, que é como a API responde", () => {
    const vazio = {
      ...projeto,
      description: null,
      statusLabel: null,
      situation: null,
      createdAt: null,
      updatedAt: null,
      tasks: null,
    };
    const resultado = esquemaProjetos.safeParse([projeto, vazio]);
    expect(resultado.success).toBe(true);
    // O projeto sem descrição não some nem leva o outro junto.
    expect(resultado.success && resultado.data).toHaveLength(2);
  });

  it("o schema detalhado é o mesmo da lista", () => {
    expect(esquemaProjetosDetalhados.safeParse([projeto]).success).toBe(true);
  });
});
