import { ApiProperty } from '@nestjs/swagger';

/**
 * A tarefa como a API devolve (#837).
 *
 * O DTO existe para o Swagger mostrar o formato de verdade. Antes, nenhuma rota
 * do projeto tinha `@ApiProperty`: o documento abria, listava as rotas e não
 * dizia nada sobre o corpo de resposta.
 *
 * Os campos opcionais são opcionais de verdade (`null` ou ausentes), porque é
 * assim que o `mapTask` responde — o documento descreve o que existe, não o que
 * seria mais bonito.
 */
export class TarefaRespostaDto {
  @ApiProperty({ example: '9f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d' })
  id: string;

  @ApiProperty({ example: 'Revisar o contrato' })
  title: string;

  @ApiProperty({ required: false, nullable: true, example: 'Vendas' })
  tag?: string | null;

  @ApiProperty({ required: false, nullable: true, example: 'tag-vendas' })
  tagClass?: string | null;

  @ApiProperty({ required: false, nullable: true, example: 'Hoje' })
  date?: string | null;

  @ApiProperty({ required: false, nullable: true, example: '2026-12-31' })
  dueDate?: string | null;

  @ApiProperty({ required: false, nullable: true })
  description?: string | null;

  @ApiProperty({ required: false, nullable: true, enum: ['low', 'medium', 'high', 'urgent'] })
  priority?: string | null;

  @ApiProperty({ required: false, nullable: true, enum: ['todo', 'in_progress', 'review', 'done', 'cancelled'] })
  status?: string | null;

  @ApiProperty({ required: false, nullable: true })
  done?: boolean | null;

  @ApiProperty({ required: false, nullable: true, example: '2026-12-29T18:00:00.000Z' })
  completedAt?: string | null;

  @ApiProperty({ required: false, nullable: true })
  assigneeId?: string | null;

  @ApiProperty({ required: false, nullable: true, example: 'Ana Ribeiro' })
  assigneeName?: string | null;

  @ApiProperty({ required: false, nullable: true, example: 'AR' })
  assigneeInitials?: string | null;

  @ApiProperty({ required: false, nullable: true, example: '#6d5efc' })
  assigneeColor?: string | null;

  @ApiProperty({ required: false, nullable: true })
  creatorId?: string | null;

  @ApiProperty({ required: false, nullable: true, example: 'Rafa Duarte' })
  creatorName?: string | null;

  @ApiProperty({ required: false, nullable: true })
  projectId?: string | null;

  @ApiProperty({ required: false, nullable: true, example: 'Expansão Sul' })
  projectName?: string | null;
}

/** O envelope de paginação que toda lista devolve (`buildPaginatedResult`). */
export class PaginacaoMetaDto {
  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 3 })
  totalPages: number;

  @ApiProperty({ example: true })
  hasNext: boolean;

  @ApiProperty({ example: false })
  hasPrev: boolean;
}

/** `GET /tasks` — lista paginada. */
export class ListaDeTarefasRespostaDto {
  @ApiProperty({ type: [TarefaRespostaDto] })
  data: TarefaRespostaDto[];

  @ApiProperty({ type: PaginacaoMetaDto })
  meta: PaginacaoMetaDto;
}

/** `GET /tasks/stats`. */
export class EstatisticasDeTarefasDto {
  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 12 })
  pending: number;

  @ApiProperty({ example: 30 })
  done: number;

  @ApiProperty({ example: 4 })
  urgent: number;
}

/** `GET /tasks/chart` — um ponto por dia, na ordem do calendário. */
export class PontoDoGraficoDeTarefasDto {
  @ApiProperty({ example: 'Seg', description: 'Rótulo do dia da semana' })
  day: string;

  @ApiProperty({ example: '2027-01-05' })
  date: string;

  @ApiProperty({ example: 7, description: 'Tarefas criadas no dia' })
  created: number;

  @ApiProperty({ example: 4, description: 'Tarefas concluídas no dia' })
  completed: number;
}
