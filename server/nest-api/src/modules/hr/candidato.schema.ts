import { z } from 'zod';

/**
 * Candidato, etapa e entrevista (#963).
 *
 * Num arquivo próprio pelo mesmo motivo da `vaga.schema.ts`: o formato é o que a
 * tela e a API combinam, e o vocabulário do funil (etapas, origem) precisa morar
 * junto dele, não espalhado no serviço.
 */

/**
 * As etapas do funil. É o mesmo enum da vaga (`HiringStage`), de propósito: vaga
 * e candidato falam das mesmas etapas, e um enum paralelo divergiria na primeira
 * mudança de vocabulário.
 */
export const ETAPAS_DO_CANDIDATO = ['screening', 'technical', 'interview', 'offer', 'hired', 'rejected'] as const;

/**
 * De onde o candidato veio. Texto na coluna e lista fechada aqui: a origem é o
 * que permite responder "de onde vem o contratado", e texto livre viraria
 * `linkedin`, `Linkedin` e `LinkedIn` em três linhas diferentes.
 */
export const ORIGENS_DO_CANDIDATO = ['site', 'linkedin', 'indicacao', 'banco', 'outro'] as const;

/**
 * E-mail do candidato, sempre em minúsculas.
 *
 * A unicidade da vaga é por e-mail e o banco compara letra por letra: sem
 * normalizar, `Ana@exemplo.com` e `ana@exemplo.com` entrariam como duas
 * candidaturas da mesma pessoa. Normalizar na entrada é o que faz a constraint
 * valer.
 */
const emailDoCandidato = z
  .string()
  .trim()
  .toLowerCase()
  .email('E-mail do candidato inválido')
  .max(254);

const linkDoCandidato = z
  .string()
  .trim()
  .max(2000, 'link longo demais')
  .refine(valor => /^https?:\/\//i.test(valor), 'o link precisa começar com http:// ou https://');

export const CandidatoSchema = z.object({
  name:        z.string().trim().min(1, 'informe o nome do candidato').max(120),
  email:       emailDoCandidato,
  phone:       z.string().trim().max(40).optional(),
  source:      z.enum(ORIGENS_DO_CANDIDATO).default('site'),
  linkedinUrl: linkDoCandidato.optional(),
  /**
   * Consentimento para guardar o currículo. Sem ele o candidato entra, mas sem
   * prazo de retenção: dado pessoal não ganha data de descarte inventada.
   */
  consent:     z.boolean().default(false),
});

/**
 * Mudança de etapa. Recusa exige motivo: é o que a pessoa do outro lado vai
 * receber, e etapa "rejected" sem motivo deixa o funil sem explicação.
 */
export const EtapaDoCandidatoSchema = z
  .object({
    stage:          z.enum(ETAPAS_DO_CANDIDATO),
    note:           z.string().trim().max(500).optional(),
    rejectedReason: z.string().trim().max(300).optional(),
  })
  .refine(entrada => entrada.stage !== 'rejected' || !!entrada.rejectedReason, {
    message: 'informe o motivo da recusa',
    path: ['rejectedReason'],
  });

/** Entrevista marcada: quando, quanto tempo, com quem e o que saiu dela. */
/**
 * O que sai de uma entrevista, na visão de quem entrevistou (#963).
 *
 * `score` é 1..5 e `recommendation` é uma das três: a ficha usa os dois para
 * resumir, então nenhum deles pode ser texto livre. `strengths` e `risks` são
 * obrigatórios porque um feedback sem os dois lados não ajuda a decidir.
 */
export const FeedbackDeEntrevistaSchema = z.object({
  score:          z.number().int().min(1, 'nota de 1 a 5').max(5, 'nota de 1 a 5'),
  strengths:      z.string().trim().min(1, 'escreva o que foi bem').max(4000),
  risks:          z.string().trim().min(1, 'escreva o que preocupa').max(4000),
  recommendation: z.enum(['seguir', 'nao_seguir', 'talvez']),
});

export const EntrevistaSchema = z.object({
  scheduledAt:    z.string().datetime({ message: 'informe a data da entrevista' }),
  durationMin:    z.number().int().min(15, 'entrevista de menos de 15 minutos não dá tempo').max(480).default(60),
  kind:           z.string().trim().max(40).default('entrevista'),
  meetingUrl:     linkDoCandidato.optional(),
  notes:          z.string().trim().max(4000).optional(),
  interviewerIds: z
    .array(z.string().uuid('entrevistador inválido'))
    .min(1, 'informe quem entrevista')
    .max(8, 'entrevista com mais de 8 pessoas não é entrevista'),
});
