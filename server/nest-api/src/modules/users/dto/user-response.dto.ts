import { ApiProperty } from '@nestjs/swagger';

/** O usuário como a lista e o detalhe devolvem (#837). Nunca inclui senha nem segredo de 2FA. */
export class UsuarioPublicoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'ana@exemplo.com' })
  email: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'Design' })
  dept: string;

  @ApiProperty({ example: 'owner', description: 'Cargo interno.' })
  roleName: string;

  @ApiProperty({ enum: ['online', 'away', 'offline'], example: 'online' })
  status: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;

  @ApiProperty({ nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ enum: ['active', 'suspended', 'pending'], example: 'active' })
  accountStatus: string;

  @ApiProperty({ example: '2025-03-02T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ nullable: true, example: '2026-12-30T12:00:00.000Z' })
  lastLoginAt: Date | null;
}

/** `GET /users/:id`: o público mais se o 2FA está ligado. */
export class UsuarioDetalhadoRespostaDto extends UsuarioPublicoRespostaDto {
  @ApiProperty({ example: true })
  twoFactorEnabled: boolean;
}

/** A paginação que acompanha as listas. */
export class MetaDaPaginaDto {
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

/** `GET /users`: a página de usuários. */
export class PaginaDeUsuariosRespostaDto {
  @ApiProperty({ type: [UsuarioPublicoRespostaDto] })
  data: UsuarioPublicoRespostaDto[];

  @ApiProperty({ type: MetaDaPaginaDto })
  meta: MetaDaPaginaDto;
}

/** `GET /users/me/preferences`: o JSON de preferências, até 16 KB. */
export class PreferenciasRespostaDto {
  @ApiProperty({ type: Object, example: { tema: 'escuro', idioma: 'pt-BR' }, description: 'Objeto livre: cada tela lê as chaves que conhece.' })
  preferences: Record<string, unknown>;
}
