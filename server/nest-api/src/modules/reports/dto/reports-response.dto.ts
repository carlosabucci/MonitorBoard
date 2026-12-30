import { ApiProperty } from '@nestjs/swagger';
import { CategoriaDoBreakdownDto, PontoDaTendenciaDto } from '../../finance/dto/finance-response.dto';

/**
 * Os KPIs do relatório (#837).
 *
 * Três campos vêm `null` de propósito, e isso é contrato: `npsScore` sem
 * pesquisa respondida, `churnRate` e `uptime` sem fonte no banco. A tela mostra
 * "indisponível" em vez de um número inventado com cara de SLA.
 */
export class KpisDoRelatorioDto {
  @ApiProperty({ example: 48200 })
  mrr: number;

  @ApiProperty({ example: 578400 })
  arr: number;

  @ApiProperty({ example: 31400 })
  expenses: number;

  @ApiProperty({ example: 16800 })
  profit: number;

  @ApiProperty({ example: 35 })
  profitMargin: number;

  @ApiProperty({ example: 21 })
  activeUsers: number;

  @ApiProperty({ example: 84 })
  tasksDone: number;

  @ApiProperty({ example: 132 })
  tasksTotal: number;

  @ApiProperty({ example: 940 })
  messagesSent: number;

  @ApiProperty({ nullable: true, example: 78, description: 'Satisfação da última pesquisa. Nulo sem pesquisa.' })
  npsScore: number | null;

  @ApiProperty({ nullable: true, example: null, description: 'Sem fonte de churn no banco.' })
  churnRate: number | null;

  @ApiProperty({ example: 6, description: 'Feedback em aberto ou em andamento.' })
  openTickets: number;

  @ApiProperty({ nullable: true, example: null, description: 'Sem fonte de uptime no banco.' })
  uptime: number | null;
}

/** `GET /reports/overview`: os KPIs do período (#837). */
export class VisaoGeralDoRelatorioRespostaDto {
  @ApiProperty({ type: KpisDoRelatorioDto })
  kpis: KpisDoRelatorioDto;

  @ApiProperty({ example: 'current', description: 'O período pedido, ou "current".' })
  period: string;
}

/** O desempenho de uma pessoa (#837). */
export class DesempenhoDaPessoaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'Design' })
  dept: string;

  @ApiProperty({ example: 'owner' })
  roleName: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;

  @ApiProperty({ example: 24 })
  tasks: number;

  @ApiProperty({ example: 19 })
  tasksDone: number;

  @ApiProperty({ example: 5 })
  tasksOpen: number;

  @ApiProperty({ example: 1 })
  tasksOverdue: number;

  @ApiProperty({ nullable: true, example: 79, description: 'Fatia das tarefas concluídas. Nulo sem tarefa: 0 seria mentira.' })
  score: number | null;

  @ApiProperty({ example: 140 })
  messages: number;

  @ApiProperty({ nullable: true, example: null, description: 'Sem fonte de commit no banco.' })
  commits: number | null;
}

/** Um dia do gráfico de atividade (#837). */
export class DiaDeAtividadeDto {
  @ApiProperty({ example: 'Seg' })
  day: string;

  @ApiProperty({ example: 12, description: 'Tarefas criadas no dia.' })
  tasks: number;

  @ApiProperty({ example: 9, description: 'Tarefas concluídas no dia.' })
  completed: number;

  @ApiProperty({ example: 34 })
  messages: number;

  @ApiProperty({ nullable: true, example: null, description: 'Sem fonte de commit no banco.' })
  commits: number | null;
}

/** `GET /reports/nps` (#837). */
export class NpsRespostaDto {
  @ApiProperty({ nullable: true, example: 78, description: 'Nulo quando nunca houve pesquisa.' })
  score: number | null;

  @ApiProperty({ nullable: true, example: 9 })
  respondents: number | null;

  @ApiProperty({ nullable: true, example: 21 })
  expected: number | null;

  @ApiProperty({ nullable: true, example: 52 })
  week: number | null;

  @ApiProperty({ nullable: true, example: 2026 })
  year: number | null;

  @ApiProperty({ nullable: true, example: null, description: 'A distribuição por respondente não é guardada por pesquisa.' })
  distribution: unknown | null;
}

/** `GET /reports/operations` (#837). */
export class OperacoesRespostaDto {
  @ApiProperty({ nullable: true, example: null, description: 'Sem fonte de uptime no banco: nulo, não 99,8%.' })
  uptime: number | null;

  @ApiProperty({ nullable: true, example: null })
  mttr: number | null;

  @ApiProperty({ nullable: true, example: null })
  incidentsThisMonth: number | null;

  @ApiProperty({ nullable: true, example: null })
  deployFrequency: number | null;

  @ApiProperty({ nullable: true, example: null })
  systems: unknown | null;
}

/** `GET /reports`: o relatório composto (#837). */
export class RelatorioCompletoRespostaDto {
  @ApiProperty({ type: VisaoGeralDoRelatorioRespostaDto })
  overview: VisaoGeralDoRelatorioRespostaDto;

  @ApiProperty({ type: [DesempenhoDaPessoaDto] })
  team: DesempenhoDaPessoaDto[];

  @ApiProperty({ type: [PontoDaTendenciaDto] })
  financial: PontoDaTendenciaDto[];

  @ApiProperty({ type: [CategoriaDoBreakdownDto] })
  expenses: CategoriaDoBreakdownDto[];

  @ApiProperty({ type: [DiaDeAtividadeDto] })
  activity: DiaDeAtividadeDto[];

  @ApiProperty({ type: NpsRespostaDto })
  nps: NpsRespostaDto;

  @ApiProperty({ type: OperacoesRespostaDto })
  operations: OperacoesRespostaDto;
}
