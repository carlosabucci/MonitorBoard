import { ApiProperty } from '@nestjs/swagger';

/** Quem é o assunto da nota, como a lista de RH devolve. */
export class PessoaDaNotaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;
}

/** Quem escreveu a nota. */
export class AutoraDaNotaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Helena Reis' })
  name: string;
}

/**
 * A nota de RH (#837).
 *
 * É o dado mais sensível do sistema: só sai para quem tem `view:hr_notes`, e a
 * remoção deixa rastro no `AuditLog`.
 */
export class NotaDeRhRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  subjectId: string;

  @ApiProperty()
  authorId: string;

  @ApiProperty({ example: 'Conversa de 1:1' })
  title: string;

  @ApiProperty({ example: 'Pediu para trocar de time no próximo trimestre.' })
  body: string;

  @ApiProperty({ example: true })
  private: boolean;

  @ApiProperty({ type: PessoaDaNotaDto, description: 'De quem é a nota.' })
  subject: PessoaDaNotaDto;

  @ApiProperty({ type: AutoraDaNotaDto, description: 'Quem escreveu.' })
  author: AutoraDaNotaDto;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  updatedAt: Date;
}

/** A vaga de recrutamento como `GET /hr/hiring` devolve (#837). */
export class VagaRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Pessoa desenvolvedora backend' })
  title: string;

  @ApiProperty({ example: 'Engenharia' })
  dept: string;

  @ApiProperty({ enum: ['screening', 'technical', 'interview', 'offer', 'hired', 'rejected'], example: 'technical' })
  stage: string;

  @ApiProperty({ example: 12 })
  candidates: number;

  @ApiProperty({ required: false, nullable: true, example: '2027-01-20T00:00:00.000Z' })
  deadline?: Date | null;

  @ApiProperty({ example: 'Alta' })
  urgency: string;

  @ApiProperty({ example: 'var(--orange)' })
  urgencyColor: string;

  @ApiProperty({ example: true })
  open: boolean;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'https://exemplo.com/vagas/123',
    description: 'Link do anúncio. Só http(s).',
  })
  linkVaga?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'BR',
    description: 'País da vaga, ISO 3166-1 alpha-2. Obrigatório no cadastro: é o que decide a lista de contratos.',
  })
  pais?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'SP',
    description: 'Estado/província, quando muda a regra de contrato.',
  })
  regiao?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'clt',
    description: 'Contrato do país, obrigatório no cadastro: BR aceita clt, pj, estagio, temporario; US aceita w2, 1099, c2c, estagio.',
  })
  tipoContrato?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    enum: ['remoto', 'hibrido', 'presencial'],
    example: 'remoto',
    description: 'Como o trabalho acontece. Presencial e híbrido exigem `cidade`.',
  })
  modeloTrabalho?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'Londrina',
    description: 'Onde a pessoa precisa estar. Separado de `regiao`, que é a unidade federativa do contrato.',
  })
  cidade?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    enum: ['estagio', 'junior', 'pleno', 'senior', 'especialista'],
    example: 'junior',
  })
  senioridade?: string | null;

  @ApiProperty({
    required: false,
    type: [String],
    example: ['Node.js', 'Postgres', 'Redes'],
    description: 'Até 12 itens, cada um até 80 caracteres. Sem repetição.',
  })
  requisitos?: string[];

  @ApiProperty({
    required: false,
    nullable: true,
    example: 5000,
    description: 'Valor fixo quando vem sozinho; piso quando vem com `remuneracaoMax`. Unidade principal da moeda.',
  })
  remuneracaoMin?: number | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 7000,
    description: 'Teto da faixa. Ausente significa valor único.',
  })
  remuneracaoMax?: number | null;

  @ApiProperty({ required: false, nullable: true, example: 'BRL', description: 'Moeda do valor, ISO 4217.' })
  moeda?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    enum: ['hora', 'dia', 'mes', 'ano'],
    example: 'mes',
    description: 'Período do valor.',
  })
  periodoRemuneracao?: string | null;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  updatedAt: Date;
}

/** Um kudo, com quem deu e quem recebeu. */
export class KudosRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  giverId: string;

  @ApiProperty()
  toId: string;

  @ApiProperty({ example: 'Valeu por assumir o plantão de sexta!' })
  message: string;

  @ApiProperty({ type: AutoraDaNotaDto })
  giver: AutoraDaNotaDto;

  @ApiProperty({ type: AutoraDaNotaDto })
  receiver: AutoraDaNotaDto;

  @ApiProperty({
    enum: ['inovacao', 'colaboracao', 'lideranca', 'resultado', 'apoio', 'qualidade'],
    nullable: true,
    description: 'Nula nos kudos anteriores à #1129: sem categoria em vez de categoria inventada.',
  })
  categoria: string | null;

  @ApiProperty({ example: '2026-12-30T12:00:00.000Z' })
  createdAt: Date;
}

/**
 * A pesquisa de pulse da semana.
 *
 * Anônima por desenho: com menos de três respondentes os números saem `null`,
 * porque com dois o número identifica quem respondeu (#158 §7).
 */
export class PesquisaDePulseRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 52 })
  week: number;

  @ApiProperty({ example: 2026 })
  year: number;

  @ApiProperty({ nullable: true, example: 78, description: 'Nulo quando há menos de três respondentes.' })
  satisfaction: number | null;

  @ApiProperty({ nullable: true, example: 62 })
  workload: number | null;

  @ApiProperty({ nullable: true, example: 71 })
  recognition: number | null;

  @ApiProperty({ nullable: true, example: 80 })
  alignment: number | null;

  @ApiProperty({ example: 9 })
  responseCount: number;

  @ApiProperty({ example: 21 })
  totalExpected: number;

  @ApiProperty({ example: '2026-12-26T12:00:00.000Z' })
  createdAt: Date;
}

/** Quem mais recebeu kudo no mês. */
export class ReconhecidoNoMesDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Marina Alves' })
  nome: string;

  @ApiProperty({ example: 'MA' })
  iniciais: string;

  @ApiProperty({ example: 4 })
  kudos: number;
}

/** Quantos kudos do mês caíram em cada categoria (#1129). */
export class CategoriaDoMesDto {
  @ApiProperty({ enum: ['inovacao', 'colaboracao', 'lideranca', 'resultado', 'apoio', 'qualidade'] })
  categoria: string;

  @ApiProperty({ example: 5 })
  kudos: number;
}

/** Os agregados do mês que o cabeçalho do Pulse mostra. */
export class AgregadosDoPulseDto {
  @ApiProperty({ example: 14 })
  totalMes: number;

  @ApiProperty({ example: 6 })
  pessoasReconhecidas: number;

  @ApiProperty({ example: 21 })
  pessoasTotal: number;

  @ApiProperty({ type: [ReconhecidoNoMesDto] })
  topReconhecidos: ReconhecidoNoMesDto[];

  @ApiProperty({ nullable: true, example: 78, description: 'Satisfação da última pesquisa. Nulo sem pesquisa ou com respondentes de menos.' })
  saude: number | null;

  @ApiProperty({ type: [CategoriaDoMesDto], nullable: true, description: 'Kudos do mês por categoria. Lista vazia quando nenhum kudo do mês tem categoria.' })
  categoriasMes: CategoriaDoMesDto[] | null;

  @ApiProperty({ type: 'object', nullable: true, example: null, description: 'Não existe tabela de reação a kudo: nulo.' })
  reacoesEnviadas: null;
}

/** `GET /hr/pulse`: a pesquisa, os últimos kudos e os agregados (#837). */
export class PulseRespostaDto {
  @ApiProperty({ type: PesquisaDePulseRespostaDto, nullable: true, description: 'Nulo quando nunca houve pesquisa.' })
  survey: PesquisaDePulseRespostaDto | null;

  @ApiProperty({ type: [KudosRespostaDto] })
  kudos: KudosRespostaDto[];

  @ApiProperty({ type: AgregadosDoPulseDto })
  agregados: AgregadosDoPulseDto;
}

/** Quem moveu o candidato de etapa, resolvido em pessoa. */
export class AutorDaEtapaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;
}

/**
 * Uma mudança de etapa do candidato (#963).
 *
 * O histórico já era gravado a cada `PATCH candidates/:id/stage`; esta é a
 * leitura dele. `from` é nulo na primeira entrada, quando o candidato nasce na
 * triagem.
 */
export class EventoDeEtapaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  candidateId: string;

  @ApiProperty({ required: false, example: 'screening', description: 'De onde veio; nulo na entrada inicial.' })
  from?: string;

  @ApiProperty({ example: 'interview' })
  to: string;

  @ApiProperty({ type: AutorDaEtapaDto, description: 'Quem moveu.' })
  by: AutorDaEtapaDto;

  @ApiProperty({ description: 'Quando a mudança aconteceu.' })
  at: Date;

  @ApiProperty({ required: false, description: 'Observação escrita na hora da mudança.' })
  note?: string;
}

/**
 * Candidato de uma vaga (#963).
 *
 * A etapa é a mesma da vaga (`HiringStage`): triagem, técnica, entrevista,
 * proposta, contratado ou recusado.
 */
export class CandidatoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  hiringRoleId: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'ana@exemplo.com', description: 'Sempre em minúsculas: a unicidade por vaga depende disso.' })
  email: string;

  @ApiProperty({ required: false, example: '+55 43 99999-0000' })
  phone?: string;

  @ApiProperty({ example: 'linkedin' })
  source: string;

  @ApiProperty({ required: false })
  linkedinUrl?: string;

  @ApiProperty({ example: 'screening' })
  stage: string;

  @ApiProperty({ description: 'Quando a etapa mudou pela última vez; é o que mede candidato parado.' })
  stageChangedAt: Date;

  @ApiProperty({ required: false })
  rejectedReason?: string;

  @ApiProperty({ required: false, description: 'Quando a pessoa consentiu em guardar o currículo.' })
  consentAt?: Date;

  @ApiProperty({ required: false, description: 'Até quando o dado pode ficar guardado.' })
  retentionUntil?: Date;

  @ApiProperty({
    type: [EventoDeEtapaDto],
    required: false,
    description: 'Histórico de etapa, do mais recente para o mais antigo (#963).',
  })
  stageEvents?: EventoDeEtapaDto[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

/** Quem entrevista: pessoa do time, com o mínimo que a tela mostra. */
export class EntrevistadorDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'AR' })
  initials: string;
}

/** Feedback de uma entrevista, na visão de quem entrevistou (#963). */
export class FeedbackDeEntrevistaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  interviewId: string;

  @ApiProperty({ type: EntrevistadorDto, description: 'Quem avaliou.' })
  author: EntrevistadorDto;

  @ApiProperty({ example: 4, description: 'Nota de 1 a 5.' })
  score: number;

  @ApiProperty({ description: 'O que foi bem.' })
  strengths: string;

  @ApiProperty({ description: 'O que preocupa.' })
  risks: string;

  @ApiProperty({ enum: ['seguir', 'nao_seguir', 'talvez'], description: 'Recomendação de quem entrevistou.' })
  recommendation: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

/** Entrevista marcada para um candidato (#963). */
export class EntrevistaRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  candidateId: string;

  @ApiProperty({ description: 'Data e hora de início, em ISO 8601.' })
  scheduledAt: Date;

  @ApiProperty({ example: 60 })
  durationMin: number;

  @ApiProperty({ example: 'entrevista' })
  kind: string;

  @ApiProperty({ required: false })
  meetingUrl?: string;

  @ApiProperty({ required: false, description: 'O que saiu da entrevista.' })
  notes?: string;

  @ApiProperty({ type: [EntrevistadorDto], description: 'Quem entrevista, já resolvido em pessoa.' })
  interviewers: EntrevistadorDto[];

  @ApiProperty({
    type: [FeedbackDeEntrevistaDto],
    required: false,
    description: 'O que saiu da entrevista, um por entrevistador (#963).',
  })
  feedback?: FeedbackDeEntrevistaDto[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
