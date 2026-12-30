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

/** Como o trabalho acontece. O cartão da vaga já mostra isso hoje como texto solto. */
export const MODELOS_DE_TRABALHO = ['remoto', 'hibrido', 'presencial'] as const;

/** Senioridade: vocabulário da empresa, por isso é lista fechada aqui e texto na coluna. */
export const SENIORIDADES = ['estagio', 'junior', 'pleno', 'senior', 'especialista'] as const;

/** Requisitos: lista curta, cada item curto. Acima disso deixa de ser requisito e vira texto. */
export const MAXIMO_DE_REQUISITOS = 12;
export const MAXIMO_POR_REQUISITO = 80;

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
  .string({ error: 'informe o país da vaga' })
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

/**
 * O formato de cada campo, sem as regras que dependem do conjunto.
 *
 * `pais` e `tipoContrato` são **obrigatórios** no cadastro desde que o
 * formulário passou a mandá-los (#972 no app, `hiringApi.create` com os oito
 * campos). Sem país a vaga não tem lista de contratos, e sem contrato a tela
 * mostra "—" numa coluna que o recrutador usa para filtrar. Na atualização eles
 * continuam opcionais, porque `partial()` vale para o corpo do PATCH.
 */
export const CamposDaVagaBase = z.object({
    linkVaga: link.optional(),
    pais,
    regiao: z.string().trim().min(1).max(60).optional(),
    tipoContrato: z
      .string({ error: 'informe o tipo de contrato' })
      .trim()
      .min(1, 'informe o tipo de contrato')
      .max(20)
      .transform(valor => valor.toLowerCase()),
    remuneracaoMin: valor.optional(),
    remuneracaoMax: valor.optional(),
    moeda: moeda.optional(),
  periodoRemuneracao: z.enum(PERIODOS_DE_REMUNERACAO).optional(),
  modeloTrabalho: z.enum(MODELOS_DE_TRABALHO).optional(),
  cidade: z.string().trim().min(1).max(120).optional(),
  senioridade: z.enum(SENIORIDADES).optional(),
  requisitos: z
    .array(z.string().trim().min(1, 'requisito vazio').max(MAXIMO_POR_REQUISITO, 'requisito acima de 80 caracteres'))
    .max(MAXIMO_DE_REQUISITOS, 'no máximo 12 requisitos')
    // Repetido não vira requisito novo, e a ordem em que a pessoa digitou é a ordem da tela.
    .transform(itens => [...new Set(itens)])
    .optional(),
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

  // Presencial e híbrido têm endereço: sem cidade a vaga não diz onde a pessoa
  // precisa estar. Remota não exige, e é o único caso em que a ausência é verdade.
  if ((vaga.modeloTrabalho === 'presencial' || vaga.modeloTrabalho === 'hibrido') && !vaga.cidade) {
    ctx.addIssue({
      code: 'custom',
      path: ['cidade'],
      message: `${vaga.modeloTrabalho} precisa da cidade onde a pessoa trabalha`,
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
