import { BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

/**
 * Upload de arquivo: o teto e o filtro ficam prontos antes da primeira rota que
 * precise deles (#838).
 *
 * A regra é uma só, e vale para toda rota futura: 10 MB e uma lista branca de
 * tipo. Arquivo em memória só até o limite — acima disso o multer corta e a
 * requisição vira 413, então o processo não engole um upload de 2 GB.
 */
export const LIMITE_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Tipos aceitos hoje: imagem, PDF e planilha — o que as telas exportam e importam. */
export const TIPOS_DE_ARQUIVO = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

/** O que o multer entrega ao `fileFilter`, tipado aqui para não depender de `@types/multer`. */
export type ArquivoRecebido = { originalname: string; mimetype: string; size?: number };

/**
 * Filtro de tipo do multer. Recusa com `BadRequestException`, que o filtro
 * global traduz no mesmo formato de erro das outras rotas — o multer devolve
 * `null` em silêncio quando o filtro não chama o callback com erro, e upload
 * recusado sem mensagem é upload que o usuário tenta de novo.
 */
export function filtroDeArquivo(tiposPermitidos: string[] = TIPOS_DE_ARQUIVO) {
  return (
    _req: unknown,
    arquivo: ArquivoRecebido,
    aceitar: (erro: Error | null, valido?: boolean) => void,
  ): void => {
    if (tiposPermitidos.includes(arquivo.mimetype)) {
      aceitar(null, true);
      return;
    }

    aceitar(
      new BadRequestException(
        `Tipo de arquivo não aceito: ${arquivo.mimetype}. Aceitos: ${tiposPermitidos.join(', ')}.`,
      ),
    );
  };
}

/**
 * Interceptor de um arquivo por requisição, com teto e filtro.
 *
 * Uso futuro: `@UseInterceptors(arquivoUnico('arquivo'))` no controller. Fica
 * aqui para a primeira rota de upload não inventar um limite próprio.
 */
export function arquivoUnico(campo = 'arquivo', limiteBytes = LIMITE_UPLOAD_BYTES) {
  return FileInterceptor(campo, {
    limits: { fileSize: limiteBytes, files: 1 },
    fileFilter: filtroDeArquivo(),
  });
}
