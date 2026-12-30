import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';

/**
 * Importação em lote (#871).
 *
 * O corpo traz as linhas já lidas do CSV — quem lê o arquivo é a tela, que
 * mostra a pré-visualização antes de confirmar. Aqui a linha é validada de novo:
 * o arquivo pode ter sido trocado entre a prévia e o envio, e a segunda
 * validação é a que vale.
 *
 * Tudo que valida entra numa transação só: ou o lote inteiro entra, ou nada
 * entra. Linha inválida não derruba as outras — ela volta no relatório com o
 * número da linha, e o que entrou entrou de verdade.
 */

/** Linha de pessoa: o mínimo para existir no sistema. */
export const LinhaDePessoaSchema = z.object({
  nome: z.string().trim().min(2, 'Nome precisa de pelo menos 2 letras.').max(100),
  email: z.string().trim().toLowerCase().email('E-mail inválido.'),
  dept: z.string().trim().max(100).optional(),
  cargo: z.string().trim().max(40).optional(),
});

/** Linha de tarefa. */
export const LinhaDeTarefaSchema = z.object({
  titulo: z.string().trim().min(3, 'Título precisa de pelo menos 3 letras.').max(300),
  projeto: z.string().trim().max(200).optional(),
  responsavel: z.string().trim().toLowerCase().email('E-mail do responsável inválido.').optional(),
  prazo: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Prazo no formato AAAA-MM-DD.').optional(),
  prioridade: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  status: z.enum(['todo', 'in_progress', 'review', 'done', 'cancelled']).optional(),
});

/** O que fazer com a linha cuja chave já existe. */
export const ModoDaImportacaoSchema = z.enum(['pular', 'atualizar']).default('pular');

export const ImportarEquipeSchema = z.object({
  linhas: z.array(z.unknown()).min(1, 'Nenhuma linha para importar.').max(2000),
  modo: ModoDaImportacaoSchema,
  /**
   * Cria um convite por pessoa criada. Desligado por padrão: convite é acesso,
   * e acesso não nasce de importação sem alguém pedir.
   */
  convidar: z.boolean().default(false),
});

export const ImportarTarefasSchema = z.object({
  linhas: z.array(z.unknown()).min(1, 'Nenhuma linha para importar.').max(2000),
  modo: ModoDaImportacaoSchema,
});

export type ImportarEquipeDto = z.infer<typeof ImportarEquipeSchema>;
export type ImportarTarefasDto = z.infer<typeof ImportarTarefasSchema>;

/** Uma linha que não entrou, com o motivo. */
export class ErroDaLinhaDto {
  @ApiProperty({ example: 7, description: 'Número da linha como a pessoa conta no arquivo (1 é o cabeçalho).' })
  linha: number;

  @ApiProperty({ required: false, example: 'email' })
  campo?: string;

  @ApiProperty({ example: 'E-mail inválido.' })
  motivo: string;
}

/** O convite criado para uma pessoa importada, quando `convidar` é verdadeiro. */
export class ConviteDaImportacaoDto {
  @ApiProperty({ example: 3 })
  linha: number;

  @ApiProperty({ example: 'ABCD-1234' })
  code: string;
}

/** O relatório do lote (#871). */
export class ResultadoDaImportacaoDto {
  @ApiProperty({ example: 12 })
  criados: number;

  @ApiProperty({ example: 3, description: 'Só com `modo: "atualizar"`; sem ele, duplicata é pulada.' })
  atualizados: number;

  @ApiProperty({ example: 2, description: 'Já existia (ou repetia dentro do próprio arquivo).' })
  pulados: number;

  @ApiProperty({ type: [ErroDaLinhaDto] })
  erros: ErroDaLinhaDto[];

  @ApiProperty({ type: [ConviteDaImportacaoDto], required: false, description: 'Só na importação de equipe com `convidar: true`.' })
  convites?: ConviteDaImportacaoDto[];
}
