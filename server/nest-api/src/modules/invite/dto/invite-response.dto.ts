import { ApiProperty } from '@nestjs/swagger';

/** Quem criou ou usou o convite. */
export class PessoaDoConviteDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'ana@exemplo.com' })
  email: string;
}

/** `POST /invites`: o código recém-gerado (#837). */
export class ConviteGeradoRespostaDto {
  @ApiProperty({ example: 'ABCD-1234' })
  code: string;

  @ApiProperty({ example: '2027-01-01T12:00:00.000Z' })
  expiresAt: Date;

  @ApiProperty({ nullable: true, example: 'Convite do time de design' })
  note: string | null;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;
}

/** O convite como a lista devolve, com o status já resolvido (#837). */
export class ConviteRespostaDto extends ConviteGeradoRespostaDto {
  @ApiProperty({ enum: ['active', 'used', 'revoked', 'expired'], example: 'active' })
  status: string;

  @ApiProperty({ nullable: true, example: '2026-12-30T12:30:00.000Z' })
  usedAt: Date | null;

  @ApiProperty({ type: PessoaDoConviteDto })
  createdBy: PessoaDoConviteDto;

  @ApiProperty({ type: PessoaDoConviteDto, nullable: true, description: 'Nulo enquanto ninguém usou.' })
  usedBy: PessoaDoConviteDto | null;
}

/** `GET /invites/stats`. */
export class EstatisticasDeConvitesRespostaDto {
  @ApiProperty({ example: 24 })
  total: number;

  @ApiProperty({ example: 5 })
  active: number;

  @ApiProperty({ example: 15 })
  used: number;

  @ApiProperty({ example: 2 })
  revoked: number;

  @ApiProperty({ example: 2 })
  expired: number;
}
