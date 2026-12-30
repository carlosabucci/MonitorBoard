import { ApiProperty } from '@nestjs/swagger';

/** Quem escreveu o comentário, como a página da pessoa mostra (#837). */
export class AutorDoComentarioDto {
  @ApiProperty({ example: '9f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d' })
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;

  @ApiProperty({ required: false, nullable: true })
  avatarUrl?: string | null;
}

/** Um comentário da página da pessoa (#837). */
export class ComentarioDaPessoaRespostaDto {
  @ApiProperty({ example: 'c1a2b3c4-d5e6-4f70-8192-a3b4c5d6e7f8' })
  id: string;

  @ApiProperty({ example: 'Combinado para segunda.', description: 'Texto do comentário, já sem espaços nas pontas.' })
  body: string;

  @ApiProperty({ example: '2026-12-30T15:00:00.000Z', format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: AutorDoComentarioDto })
  author: AutorDoComentarioDto;
}
