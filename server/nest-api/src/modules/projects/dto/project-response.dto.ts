import { ApiProperty } from '@nestjs/swagger';

/** Membro do projeto, como `teamFull` devolve (#837). */
export class MembroDoProjetoDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;
}

/** Contagem de tarefas do projeto, separando o que terminou do que está em revisão. */
export class ContagemDeTarefasDoProjetoDto {
  @ApiProperty({ example: 29 })
  total: number;

  @ApiProperty({ example: 24 })
  done: number;

  @ApiProperty({ example: 3 })
  review: number;
}

/**
 * O projeto como `GET /projects` devolve.
 *
 * `deadline` sai em ISO: quem formata para o idioma de quem usa é a tela.
 * `team` são as iniciais, essas sim vêm prontas do servidor.
 */
export class ProjetoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Redesign do app' })
  name: string;

  @ApiProperty({ required: false })
  description?: string;

  @ApiProperty({ example: '#6d5efc' })
  color: string;

  @ApiProperty({ example: 82 })
  progress: number;

  @ApiProperty({ example: 'Em dia' })
  status: string;

  @ApiProperty({ required: false, example: 'Em dia' })
  statusLabel?: string;

  @ApiProperty({
    required: false,
    enum: ['todo', 'in_progress', 'in_review', 'late', 'paused', 'done', 'cancelled'],
    description: 'Situação derivada pelo servidor a partir das tarefas e do prazo.',
  })
  situation?: string;

  @ApiProperty({ type: ContagemDeTarefasDoProjetoDto, required: false })
  tasks?: ContagemDeTarefasDoProjetoDto;

  @ApiProperty({ nullable: true, example: '2026-12-28T00:00:00.000Z', description: 'Instante em ISO: a tela formata.' })
  deadline: string | null;

  @ApiProperty({ required: false, nullable: true })
  startDate?: string | null;

  @ApiProperty({ type: [String], example: ['AR', 'DP'], description: 'Iniciais do time.' })
  team: string[];

  @ApiProperty({ type: [MembroDoProjetoDto] })
  teamFull: MembroDoProjetoDto[];

  @ApiProperty({ example: 29 })
  taskCount: number;

  @ApiProperty({ example: 'var(--blue-tint)' })
  statusBg: string;

  @ApiProperty({ example: 'var(--blue)' })
  statusColor: string;

  @ApiProperty({ required: false })
  createdAt?: string;

  @ApiProperty({ required: false })
  updatedAt?: string;
}
