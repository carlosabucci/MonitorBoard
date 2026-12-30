import { ApiProperty } from '@nestjs/swagger';

/** Quem escreveu o feedback. */
export class AutorDoFeedbackDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;
}

/** O feedback como a lista devolve (#837). */
export class FeedbackRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Busca global não acha tarefa arquivada' })
  title: string;

  @ApiProperty({ example: 'Digitei o nome e nada apareceu, mesmo com a tarefa existindo.' })
  description: string;

  @ApiProperty({ enum: ['bug_report', 'suggestion', 'complaint', 'praise'], example: 'bug_report' })
  type: string;

  @ApiProperty({ enum: ['open', 'in_progress', 'resolved', 'closed'], example: 'open' })
  status: string;

  @ApiProperty({ example: 'medium' })
  priority: string;

  @ApiProperty()
  authorId: string;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  updatedAt: Date;

  @ApiProperty({ nullable: true, example: null })
  resolvedAt: Date | null;

  @ApiProperty({ type: AutorDoFeedbackDto, required: false })
  author?: AutorDoFeedbackDto;
}

/** `GET /feedback/access/check`: quem pergunta se pode usar o módulo. */
export class AcessoAoFeedbackRespostaDto {
  @ApiProperty({ example: true })
  hasAccess: boolean;

  @ApiProperty({ example: false, description: 'O dono entra sempre, sem estar na lista.' })
  isOwner: boolean;
}

/** Uma pessoa com acesso ao módulo de feedback. */
export class AcessoConcedidoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  userId: string;

  @ApiProperty({ example: 'u-001' })
  grantedBy: string;

  @ApiProperty({ example: '2026-12-01T12:00:00.000Z' })
  grantedAt: Date;

  @ApiProperty({ type: AutorDoFeedbackDto, description: 'A pessoa com acesso.' })
  user: AutorDoFeedbackDto;
}

/** `GET /feedback/access/users`: todos os ativos, com a marca de quem já tem acesso. */
export class PessoaComAcessoRespostaDto extends AutorDoFeedbackDto {
  @ApiProperty({ example: 'ana@exemplo.com' })
  email: string;

  @ApiProperty({ example: 'owner' })
  roleName: string;

  @ApiProperty({ example: false })
  hasAccess: boolean;
}
