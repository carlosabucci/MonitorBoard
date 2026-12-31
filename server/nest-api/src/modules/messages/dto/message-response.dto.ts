import { ApiProperty } from '@nestjs/swagger';

/** Quem mandou a mensagem, como a caixa de entrada devolve. */
export class RemetenteDaMensagemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;

  @ApiProperty({ example: 'owner' })
  roleName: string;

  @ApiProperty({ example: 'Design' })
  dept: string;
}

/** Quem recebeu, como a pasta de enviadas devolve. */
export class DestinatarioDaMensagemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Diego Prado' })
  name: string;

  @ApiProperty({ example: 'DP' })
  initials: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#11998e,#38ef7d)' })
  avatarGradient: string;
}

/** Uma mensagem na caixa de entrada (#837). */
export class MensagemDaCaixaRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Contrato da API' })
  subject: string;

  @ApiProperty({ example: 'Subi o esqueleto em Rust com health e version.' })
  body: string;

  @ApiProperty({
    example: 'Subi o esqueleto em Rust com health e version.',
    description: 'Primeiras 120 letras do corpo, em uma linha. O corpo completo vem no GET /messages/:id.',
  })
  preview: string;

  @ApiProperty({ example: false, description: 'Comunicado para toda a empresa.' })
  isBroadcast: boolean;

  @ApiProperty({ example: true })
  unread: boolean;

  @ApiProperty({ example: false })
  starred: boolean;

  @ApiProperty({ example: false })
  archived: boolean;

  @ApiProperty({ example: false })
  deleted: boolean;

  @ApiProperty({ example: 'Há 40 min', description: 'Tempo relativo, pronto para a tela.' })
  time: string;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ enum: ['inbox'], example: 'inbox' })
  folder: string;

  @ApiProperty({ type: RemetenteDaMensagemDto })
  sender: RemetenteDaMensagemDto;
}

/** Uma mensagem na pasta de enviadas (#837). */
export class MensagemEnviadaRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  subject: string;

  @ApiProperty()
  body: string;

  @ApiProperty()
  isBroadcast: boolean;

  @ApiProperty({ example: 'Ontem' })
  time: string;

  @ApiProperty({ example: '2026-12-29T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ enum: ['sent'], example: 'sent' })
  folder: string;

  @ApiProperty({ type: DestinatarioDaMensagemDto, nullable: true, description: 'Nulo em comunicado, que não tem um destinatário.' })
  recipient: DestinatarioDaMensagemDto | null;
}

/** A mensagem crua, como as rotas de escrita e o detalhe devolvem (#837). */
export class MensagemRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  subject: string;

  @ApiProperty()
  body: string;

  @ApiProperty()
  senderId: string;

  @ApiProperty({ nullable: true })
  recipientId: string | null;

  @ApiProperty()
  isBroadcast: boolean;

  @ApiProperty({ nullable: true })
  readAt: Date | null;

  @ApiProperty({ nullable: true })
  starredAt: Date | null;

  @ApiProperty({ nullable: true })
  archivedAt: Date | null;

  @ApiProperty({ nullable: true })
  deletedAt: Date | null;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  updatedAt: Date;
}

/** `GET /messages/unread-count`. */
export class ContagemDeNaoLidasRespostaDto {
  @ApiProperty({ example: 4 })
  count: number;
}
