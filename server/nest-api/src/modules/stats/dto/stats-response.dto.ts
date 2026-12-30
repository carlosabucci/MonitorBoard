import { ApiProperty } from '@nestjs/swagger';

/** O painel do dashboard como `GET /stats` devolve (#837). */
export class PainelRespostaDto {
  @ApiProperty({ example: 12, description: 'Mensagens na caixa do usuário, incluindo os comunicados.' })
  inbox: number;

  @ApiProperty({ example: 4, description: 'Quantas dessas mensagens ele ainda não leu.' })
  inboxUnread: number;

  @ApiProperty({ example: 18, description: 'Tarefas em que ele é responsável ou criador.' })
  todo: number;

  @ApiProperty({ example: 7, description: 'Quantas dessas tarefas ainda não terminaram.' })
  todoPending: number;

  @ApiProperty({ example: 3 })
  notifications: number;

  @ApiProperty({ example: 5, description: 'Pessoas com status online agora.' })
  onlineNow: number;

  @ApiProperty({ example: 21, description: 'Pessoas ativas na empresa.' })
  onlineTotal: number;
}
