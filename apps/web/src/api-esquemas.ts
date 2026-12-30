/**
 * O formato das respostas da API, verificado em execução (#836).
 *
 * O `packages/contracts` garante o formato em tempo de compilação — e compilar
 * não é verificar: se a API parar de mandar um campo, o app continua compilando
 * e a tela quebra em silêncio na hora de renderizar. Aqui o mesmo formato vira
 * schema Zod, o tipo passa a sair do schema (`z.infer`), e a resposta é
 * conferida antes de virar dado.
 *
 * A migração é incremental: rota que ainda não tem schema continua como antes.
 */
import { z } from "zod";

/** Pessoa resumida dentro de uma tarefa. */
const pessoaResumida = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  initials: z.string().optional(),
  avatarGradient: z.string().optional(),
});

const criadorResumido = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
});

const projetoResumido = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
});

/**
 * Tarefa como a API devolve.
 *
 * Os campos opcionais são opcionais de verdade (`undefined` ou `null`), porque é
 * assim que a API responde hoje — o schema descreve o que existe, não o que
 * seria mais bonito.
 */
export const esquemaTarefa = z.object({
  id: z.string(),
  title: z.string(),
  tag: z.string().nullish(),
  tagClass: z.string().nullish(),
  date: z.string().nullish(),
  dueDate: z.string().nullish(),
  description: z.string().nullish(),
  priority: z.string().nullish(),
  status: z.string().nullish(),
  done: z.boolean().nullish(),
  completedAt: z.string().nullish(),
  assigneeId: z.string().nullish(),
  assigneeName: z.string().nullish(),
  assigneeInitials: z.string().nullish(),
  assigneeColor: z.string().nullish(),
  creatorId: z.string().nullish(),
  creatorName: z.string().nullish(),
  projectId: z.string().nullish(),
  projectName: z.string().nullish(),
  assignee: pessoaResumida.nullish(),
  creator: criadorResumido.nullish(),
  project: projetoResumido.nullish(),
});

export type TarefaDaApi = z.infer<typeof esquemaTarefa>;

/**
 * `GET /tasks` responde de duas formas no código atual (lista direta ou
 * embrulhada em `data`); o schema aceita as duas e quem consome normaliza.
 */
export const esquemaListaDeTarefas = z.union([
  z.array(esquemaTarefa),
  z.object({ data: z.array(esquemaTarefa) }),
]);

export type ListaDeTarefasDaApi = z.infer<typeof esquemaListaDeTarefas>;
