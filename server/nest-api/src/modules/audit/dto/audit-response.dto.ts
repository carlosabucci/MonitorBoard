import { ApiProperty } from '@nestjs/swagger';

/** Quem fez a ação auditada. */
export class AutorDaAuditoriaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'ana@exemplo.com' })
  email: string;

  @ApiProperty({ example: 'owner' })
  roleName: string;
}

/** Uma linha do log de auditoria (#837). */
export class AuditoriaRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ nullable: true, description: 'Nulo quando a ação não tem usuário (sistema).' })
  userId: string | null;

  @ApiProperty({ example: 'role_change' })
  action: string;

  @ApiProperty({ nullable: true, example: 'User' })
  resource: string | null;

  @ApiProperty({ nullable: true })
  resourceId: string | null;

  @ApiProperty({ nullable: true, description: 'O que mudou: o valor anterior.' })
  oldValue: Record<string, unknown> | null;

  @ApiProperty({ nullable: true, description: 'O valor novo.' })
  newValue: Record<string, unknown> | null;

  @ApiProperty({ nullable: true })
  ipAddress: string | null;

  @ApiProperty({ nullable: true })
  userAgent: string | null;

  @ApiProperty({ nullable: true })
  metadata: Record<string, unknown> | null;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ type: AutorDaAuditoriaDto, nullable: true })
  user: AutorDaAuditoriaDto | null;
}

/** `GET /audit/summary`: os números dos últimos sete dias. */
export class ResumoDaAuditoriaRespostaDto {
  @ApiProperty({ example: 132 })
  totalLastWeek: number;

  @ApiProperty({ example: 48 })
  logins: number;

  @ApiProperty({ example: 3 })
  roleChanges: number;

  @ApiProperty({ example: 11, description: 'Acessos a financeiro e RH, remoções e suspensões.' })
  sensitiveActions: number;
}

/** `GET /audit`: a página de logs, no mesmo envelope de paginação das outras listas. */
export class PaginaDeAuditoriaRespostaDto {
  @ApiProperty({ type: [AuditoriaRespostaDto] })
  data: AuditoriaRespostaDto[];

  @ApiProperty({ type: Object, description: 'A mesma paginação das outras listas (total, page, limit, totalPages, hasNext, hasPrev).', example: { total: 132, page: 1, limit: 50, totalPages: 3, hasNext: true, hasPrev: false } })
  meta: Record<string, unknown>;
}
