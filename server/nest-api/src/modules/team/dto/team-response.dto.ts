import { ApiProperty } from '@nestjs/swagger';

/** O membro da equipe como `GET /team` devolve (#837). */
export class MembroDaEquipeRespostaDto {
  @ApiProperty({ example: '9f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d' })
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'Produto' })
  dept: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;

  @ApiProperty({ required: false, nullable: true })
  avatarUrl?: string | null;

  @ApiProperty({ enum: ['online', 'away', 'offline'], example: 'online' })
  status: 'online' | 'away' | 'offline';

  @ApiProperty({ example: 'admin', description: 'Cargo interno; o rótulo legível vem em `role`.' })
  roleName: string;

  @ApiProperty({ example: 'Administrador', description: 'Rótulo do cargo, pronto para a tela.' })
  role: string;

  @ApiProperty({ example: '#6d5efc1a', description: 'Fundo do selo de cargo.' })
  roleBg: string;

  @ApiProperty({ example: '#6d5efc', description: 'Cor do texto do selo de cargo.' })
  roleColor: string;

  @ApiProperty({ required: false, nullable: true, example: '2026-12-30T11:00:00.000Z' })
  lastLoginAt?: string | null;
}

/** `GET /team/stats`. */
export class EstatisticasDaEquipeDto {
  @ApiProperty({ example: 12 })
  total: number;

  @ApiProperty({ example: 5 })
  online: number;

  @ApiProperty({ example: 1 })
  away: number;

  @ApiProperty({ example: 6 })
  offline: number;
}

/** `PATCH /team/status`: o que a rota devolve depois de gravar a presença. */
export class StatusDePresencaRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: ['online', 'away', 'offline'], example: 'away' })
  status: string;
}
