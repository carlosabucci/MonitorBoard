import { z } from 'zod';

/**
 * O que a vaga guarda além do básico: anúncio, país, contrato do país e
 * remuneração (#952).
 *
 * Fica num arquivo próprio porque a regra é grande e tem duas partes que precisam
 * morar juntas: o formato de cada campo e a **lista de contratos por país**. Se a
 * lista ficasse no serviço e o formato aqui, a primeira vez que alguém acrescentar
 * um país mudaria um sem o outro.
 */

/**
 * Contrato por país. Lista fechada e explícita: contrato é política de cada país,
 * e "qualquer texto" no banco é como se acaba com `CLT`, `clt ` e `Clt` na mesma
 * coluna. País fora deste mapa é recusado — quem quiser acrescentar um país
 * acrescenta aqui e no `MOEDA_SUGERIDA`.
 */
export const CONTRATOS_POR_PAIS: Record<string, readonly string[]> = {
  BR: ['clt', 'pj', 'estagio', 'temporario'],
  US: ['w2', '1099', 'c2c', 'estagio'],
};

/** Moeda que o formulário sugere ao escolher o país. Não é regra: o campo manda. */
export const MOEDA_SUGERIDA: Record<string, string> = {
  BR: 'BRL',
  US: 'USD',
};

export const PERIODOS_DE_REMUNERACAO = ['hora', 'dia', 'mes', 'ano'] as const;

const link = z
  .string()
  .trim()
  .max(2000, 'linkVaga é longo demais')
  .refine(valor => /^https?:\/\//i.test(valor), 'linkVaga precisa começar com http:// ou https://')
  .refine(
    valor => {
      try {
        new URL(valor);
        return true;
      } catch {
        return false;
      }
    },
    'linkVaga precisa ser uma URL válida',
  );

const pais = z
  .string()
  .trim()
  .length(2, 'pais usa o código de duas letras (BR, US)')
  .transform(valor => valor.toUpperCase())
  .refine(valor => valor in CONTRATOS_POR_PAIS, 'pais sem lista de contratos definida');

const moeda = z
  .string()
  .trim()
  .length(3, 'moeda usa o código de três letras (BRL, USD)')
  .transform(valor => valor.toUpperCase());

const valor = z.number().int('remuneração é em unidade inteira da moeda').positive('remuneração precisa ser positiva');

/** O formato de cada campo, sem as regras que dependem do conjunto. */
export const CamposDaVagaBase = z.object({
    linkVaga: link.optional(),
    pais: pais.optional(),
    regiao: z.string().trim().min(1).max(60).optional(),
    tipoContrato: z.string().trim().min(1).max(20).transform(valor => valor.toLowerCase()).optional(),
    remuneracaoMin: valor.optional(),
    remuneracaoMax: valor.optional(),
    moeda: moeda.optional(),
  periodoRemuneracao: z.enum(PERIODOS_DE_REMUNERACAO).optional(),
});

/**
 * As regras que só fazem sentido olhando o conjunto: contrato dentro do país,
 * faixa coerente, valor com moeda e período.
 *
 * Valem nas duas pontas — cadastro e atualização. Na atualização, a regra roda
 * sobre o que veio no corpo: formulário que manda o registro inteiro é conferido
 * inteiro, e corpo parcial que manda só um lado da faixa recebe a recusa com o
 * motivo, em vez de gravar um estado que a tela não sabe mostrar.
 */
function aplicarRegrasDaVaga(vaga: z.infer<typeof CamposDaVagaBase>, ctx: z.RefinementCtx): void {
    // Contrato só existe dentro de um país: sem país não há lista para conferir.
    if (vaga.tipoContrato && !vaga.pais) {
      ctx.addIssue({
        code: 'custom',
        path: ['pais'],
        message: 'informe o país para validar o tipo de contrato',
      });
    }

    if (vaga.tipoContrato && vaga.pais) {
      const contratos = CONTRATOS_POR_PAIS[vaga.pais] ?? [];
      if (!contratos.includes(vaga.tipoContrato)) {
        ctx.addIssue({
          code: 'custom',
          path: ['tipoContrato'],
          message: `${vaga.tipoContrato} não existe para ${vaga.pais} (use ${contratos.join(', ')})`,
        });
      }
    }

    const temValor = vaga.remuneracaoMin !== undefined || vaga.remuneracaoMax !== undefined;

    if (temValor && !vaga.moeda) {
      ctx.addIssue({ code: 'custom', path: ['moeda'], message: 'informe a moeda do valor' });
    }

    if (temValor && !vaga.periodoRemuneracao) {
      ctx.addIssue({
        code: 'custom',
        path: ['periodoRemuneracao'],
        message: 'informe o período do valor (hora, dia, mes ou ano)',
      });
    }

    if (vaga.remuneracaoMax !== undefined && vaga.remuneracaoMin === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['remuneracaoMin'],
        message: 'informe o valor mínimo: o máximo sozinho não forma faixa',
      });
    }

    if (
      vaga.remuneracaoMin !== undefined &&
      vaga.remuneracaoMax !== undefined &&
      vaga.remuneracaoMax < vaga.remuneracaoMin
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['remuneracaoMax'],
        message: 'o máximo não pode ser menor que o mínimo',
      });
    }

  if (!temValor && vaga.moeda) {
    ctx.addIssue({ code: 'custom', path: ['moeda'], message: 'moeda sem valor não significa nada' });
  }
}

/** Cadastro: formato + regras. */
export const CamposDaVagaSchema = CamposDaVagaBase.superRefine(aplicarRegrasDaVaga);

/** Atualização: os mesmos campos, todos opcionais, com as mesmas regras. */
export const CamposDaVagaAtualizacaoSchema = CamposDaVagaBase.partial().superRefine(aplicarRegrasDaVaga);

export type CamposDaVaga = z.infer<typeof CamposDaVagaBase>;
