import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';
import { CamposDaVagaAtualizacaoSchema, CamposDaVagaSchema } from './vaga.schema';
import { CandidatoSchema, EntrevistaSchema, EtapaDoCandidatoSchema, FeedbackDeEntrevistaSchema } from './candidato.schema';
import { KudoSchema, contarKudosPorCategoria } from './kudo.schema';

/**
 * Quanto tempo o currículo fica guardado depois do consentimento (#963).
 *
 * Dois anos é o prazo que a tela promete ao candidato; mudar aqui muda o que a
 * pessoa leu, então o número fica num lugar só, com nome.
 */
const MESES_DE_RETENCAO = 24;

/**
 * A mesma data, `meses` à frente — sem escorregar para o mês seguinte.
 *
 * `setMonth` transborda: 31 de janeiro + 1 mês vira 3 de março, porque 31 de
 * fevereiro não existe. Para prazo de retenção, isso é dado guardado mais tempo
 * do que a pessoa consentiu. Aqui o dia é limitado ao último do mês de destino.
 */
function daquiAMeses(base: Date, meses: number): Date {
  const data = new Date(base);
  const dia = data.getDate();
  data.setDate(1);
  data.setMonth(data.getMonth() + meses);
  // Dia 0 do mês seguinte é o último dia do mês de destino.
  const ultimoDia = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate();
  data.setDate(Math.min(dia, ultimoDia));
  return data;
}

const HrNoteSchema = z.object({
  subjectId: z.string().uuid(),
  title:     z.string().min(1).max(300),
  body:      z.string().min(1),
  private:   z.boolean().default(true),
});

const CamposBaseDaVaga = z.object({
  title:        z.string().min(1).max(300),
  dept:         z.string().min(1),
  stage:        z.enum(['screening','technical','interview','offer','hired','rejected']).default('screening'),
  candidates:   z.number().int().min(0).default(0),
  deadline:     z.string().datetime().optional(),
  urgency:      z.string().default('Normal'),
  urgencyColor: z.string().default('var(--blue)'),
  open:         z.boolean().default(true),
});

// Link, país, contrato do país e remuneração (#952) vivem em `vaga.schema.ts`: a
// regra é grande e precisa ficar ao lado da lista de contratos por país.
const HiringRoleSchema = CamposBaseDaVaga.and(CamposDaVagaSchema);

// Atualização: todo campo opcional, com as mesmas regras da #952 rodando sobre o
// que veio no corpo. Formulário que manda o registro inteiro é conferido inteiro.
const HiringRoleAtualizacaoSchema = CamposBaseDaVaga.partial().and(CamposDaVagaAtualizacaoSchema);

const MIN_RESPONDENTES_PULSE = 3;

@Injectable()
export class HrService {
  constructor(private readonly prisma: PrismaService) {}

  async getNotes(requesterId: string, subjectId?: string) {
    return this.prisma.hrNote.findMany({
      where: subjectId ? { subjectId } : {},
      include: {
        subject: { select: { id: true, name: true, initials: true } },
        author:  { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createNote(dto: unknown, authorId: string) {
    const data = parseInput(HrNoteSchema, dto);
    const user = await this.prisma.user.findUnique({ where: { id: data.subjectId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return this.prisma.hrNote.create({ data: { ...data, authorId } });
  }

  async deleteNote(id: string, requesterId: string) {
    const note = await this.prisma.hrNote.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Nota não encontrada');
    if (note.authorId !== requesterId) throw new ForbiddenException('Apenas o autor pode remover');
    // Nota de RH é o dado mais sensível do sistema: a remoção deixa rastro em
    // `AuditLog`, com quem apagou, de quem era e o título (#158 §7). O corpo da
    // nota não vai para a auditoria. As duas escritas vão na mesma transação:
    // nota não pode sumir sem rastro, nem o rastro ficar sem a remoção.
    await this.prisma.$transaction([
      this.prisma.hrNote.delete({ where: { id } }),
      this.prisma.auditLog.create({
        data: {
          userId:     requesterId,
          action:     'hr_note_delete',
          resource:   'HrNote',
          resourceId: id,
          oldValue:   { subjectId: note.subjectId, title: note.title },
        },
      }),
    ]);
    return { message: 'Nota removida' };
  }

  /**
   * A vaga como o app a recebe.
   *
   * A coluna do contador chama `candidateCount` (o plural `candidates` ficou
   * para a lista de candidatos, #963), mas o contrato com o app não muda: ele
   * continua lendo `candidates`. A tradução fica aqui, num lugar só.
   */
  private comoVagaDaApi<T extends { candidateCount: number; _count?: { candidates: number } }>(vaga: T) {
    // O campo é renomeado **no lugar**: espalhar e acrescentar no fim mudaria a
    // ordem das chaves, e o contrato compara o corpo serializado das duas APIs.
    const saida: Record<string, unknown> = {};
    for (const [chave, valor] of Object.entries(vaga)) {
      // `_count` é detalhe da consulta, não campo da API.
      if (chave === '_count') continue;
      // A contagem que o app mostra é a da lista de candidatos (#963); a coluna
      // `candidateCount` é o contador antigo e só serve de reserva.
      saida[chave === 'candidateCount' ? 'candidates' : chave] = chave === 'candidateCount'
        ? (vaga._count?.candidates ?? valor)
        : valor;
    }
    return saida;
  }

  async getHiringRoles() {
    const vagas = await this.prisma.hiringRole.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { candidates: true } } },
    });
    return vagas.map(vaga => this.comoVagaDaApi(vaga));
  }

  /** A vaga como a API devolve, com a contagem real de candidatos (#963). */
  private async vagaComContagem(id: string) {
    const vaga = await this.prisma.hiringRole.findUnique({
      where: { id },
      include: { _count: { select: { candidates: true } } },
    });
    return vaga ? this.comoVagaDaApi(vaga) : null;
  }

  async createHiringRole(dto: unknown) {
    const { candidates, ...data } = parseInput(HiringRoleSchema, dto);
    const vaga = await this.prisma.hiringRole.create({
      data: {
        ...data,
        candidateCount: candidates,
        deadline: data.deadline ? new Date(data.deadline) : undefined,
      },
    });
    return (await this.vagaComContagem(vaga.id)) ?? this.comoVagaDaApi(vaga);
  }

  async updateHiringRole(id: string, dto: unknown) {
    const { candidates, ...data } = parseInput(HiringRoleAtualizacaoSchema, dto);

    // Id que não existe é 404, não erro do servidor (divergência 16 do
    // `docs/contract-divergences.md`): o `update` do Prisma estourava e virava 500.
    const existe = await this.prisma.hiringRole.findUnique({ where: { id }, select: { id: true } });
    if (!existe) throw new NotFoundException('Vaga não encontrada');

    try {
      const vaga = await this.prisma.hiringRole.update({
        where: { id },
        data: { ...data, ...(candidates === undefined ? {} : { candidateCount: candidates }) },
      });
      return (await this.vagaComContagem(vaga.id)) ?? this.comoVagaDaApi(vaga);
    } catch (erro) {
      // Corrida: outra requisição apagou a vaga entre a checagem e o update. O P2025 não
      // chega ao filtro que o traduz, então a tradução para 404 fica aqui.
      if ((erro)?.code === 'P2025') throw new NotFoundException('Vaga não encontrada');
      throw erro;
    }
  }

  // ─── Recrutamento: candidato, etapa e entrevista (#963) ────────────────────

  /**
   * Candidatos de uma vaga, do mais recente movimento para o mais antigo.
   *
   * A tela agrupa por etapa, então a ordem que importa é "quem mexeu por último
   * primeiro": é o que faz o candidato parado aparecer no fim da coluna.
   */
  async getCandidatos(vagaId: string) {
    await this.exigirVaga(vagaId);
    return this.prisma.candidate.findMany({
      where: { hiringRoleId: vagaId },
      orderBy: [{ stageChangedAt: 'desc' }],
      include: {
        _count: { select: { interviews: true } },
        // O histórico é gravado desde que a mudança de etapa existe; a ficha do
        // candidato passou a mostrá-lo (#963), então ele vem junto com a lista
        // em vez de custar uma chamada por candidato.
        stageEvents: { orderBy: { at: 'desc' }, include: { by: { select: { id: true, name: true, initials: true } } } },
      },
    });
  }

  /**
   * Histórico de etapa de um candidato, do mais recente para o mais antigo.
   *
   * Só leitura: quem escreve é `moverCandidato`, dentro da transação que muda a
   * etapa. Existe como rota própria para a ficha poder atualizar a linha do
   * tempo sem recarregar a vaga inteira.
   */
  async getEventosDeEtapa(candidatoId: string) {
    await this.exigirCandidato(candidatoId);
    return this.prisma.candidateStageEvent.findMany({
      where: { candidateId: candidatoId },
      orderBy: { at: 'desc' },
      include: { by: { select: { id: true, name: true, initials: true } } },
    });
  }

  async createCandidato(vagaId: string, dto: unknown, autorId: string) {
    await this.exigirVaga(vagaId);
    const data = parseInput(CandidatoSchema, dto);
    const agora = new Date();

    try {
      return await this.prisma.$transaction(async (tx) => {
        const candidato = await tx.candidate.create({
          data: {
            hiringRoleId:   vagaId,
            name:           data.name,
            email:          data.email,
            phone:          data.phone,
            source:         data.source,
            linkedinUrl:    data.linkedinUrl,
            stage:          'screening',
            stageChangedAt: agora,
            // Sem consentimento não há prazo de descarte: inventar uma data para
            // dado pessoal é pior do que não ter data.
            consentAt:      data.consent ? agora : null,
            retentionUntil: data.consent ? daquiAMeses(agora, MESES_DE_RETENCAO) : null,
          },
        });

        // O primeiro evento fecha o histórico: sem ele, "mudou de etapa" nunca
        // teria o começo, e a conversão do funil ficaria sem origem.
        await tx.candidateStageEvent.create({
          data: { candidateId: candidato.id, to: 'screening', byId: autorId, at: agora },
        });

        // O contador da vaga é o que a tela mostra hoje ("4 candidatos") enquanto
        // ela não lê a lista. Sem esta linha, candidato novo entra e o número no
        // cartão continua o de antes — e a contagem só voltaria a bater no dia em
        // que virar derivada.
        await tx.hiringRole.update({
          where: { id: vagaId },
          data: { candidateCount: { increment: 1 } },
        });

        return candidato;
      });
    } catch (erro) {
      // Unicidade por vaga e e-mail. A mensagem diz o que fazer, não o que o banco reclamou.
      if ((erro)?.code === 'P2002') {
        throw new ConflictException('Este e-mail já está candidatado a esta vaga');
      }
      throw erro;
    }
  }

  /**
   * Move o candidato de etapa e registra o movimento.
   *
   * As duas escritas vão na mesma transação: etapa nova sem histórico deixaria o
   * funil mentindo, e histórico sem etapa nova é rastro de uma mudança que não
   * aconteceu.
   */
  async moverCandidato(id: string, dto: unknown, autorId: string) {
    const data = parseInput(EtapaDoCandidatoSchema, dto);
    const atual = await this.prisma.candidate.findUnique({
      where: { id },
      select: { id: true, stage: true },
    });
    if (!atual) throw new NotFoundException('Candidato não encontrado');

    const agora = new Date();
    return this.prisma.$transaction(async (tx) => {
      const candidato = await tx.candidate.update({
        where: { id },
        data: {
          stage:          data.stage,
          stageChangedAt: agora,
          // Sair de "recusado" limpa o motivo: ele pertencia àquela etapa.
          rejectedReason: data.stage === 'rejected' ? (data.rejectedReason ?? null) : null,
        },
      });

      await tx.candidateStageEvent.create({
        data: {
          candidateId: id,
          from:        atual.stage,
          to:          data.stage,
          byId:        autorId,
          at:          agora,
          note:        data.note,
        },
      });

      return candidato;
    });
  }

  async getEntrevistas(candidatoId: string) {
    await this.exigirCandidato(candidatoId);
    return this.prisma.interview.findMany({
      where: { candidateId: candidatoId },
      orderBy: { scheduledAt: 'asc' },
      include: {
        interviewers: { include: { user: { select: { id: true, name: true, initials: true } } } },
        feedback: { include: { author: { select: { id: true, name: true, initials: true } } }, orderBy: { createdAt: 'asc' } },
      },
    });
  }

  async createEntrevista(candidatoId: string, dto: unknown) {
    await this.exigirCandidato(candidatoId);
    const data = parseInput(EntrevistaSchema, dto);

    // Entrevistador tem que existir **e** estar ativo: a chave estrangeira
    // recusaria só o inexistente, e escalar conta desativada deixa a entrevista
    // sem quem faça. O erro diz qual campo está errado em vez de estourar a FK.
    const existentes = await this.prisma.user.count({
      where: { id: { in: data.interviewerIds }, accountStatus: 'active' },
    });
    if (existentes !== data.interviewerIds.length) {
      throw new BadRequestException('Entrevistador não encontrado ou inativo');
    }

    return this.prisma.interview.create({
      data: {
        candidateId: candidatoId,
        scheduledAt: new Date(data.scheduledAt),
        durationMin: data.durationMin,
        kind:        data.kind,
        meetingUrl:  data.meetingUrl,
        notes:       data.notes,
        interviewers: { create: data.interviewerIds.map(userId => ({ userId })) },
      },
      include: { interviewers: { include: { user: { select: { id: true, name: true, initials: true } } } } },
    });
  }

  /**
   * O que saiu de uma entrevista (#963), um registro por entrevistador.
   *
   * Só leitura aqui: a escrita é `criarFeedback`, que exige que quem escreve
   * seja um dos entrevistadores daquela conversa.
   */
  async getFeedbackDaEntrevista(entrevistaId: string) {
    await this.exigirEntrevista(entrevistaId);
    return this.prisma.interviewFeedback.findMany({
      where: { interviewId: entrevistaId },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { id: true, name: true, initials: true } } },
    });
  }

  /**
   * Grava o feedback de quem entrevistou.
   *
   * Duas regras que a FK não cobre: quem escreve tem de estar na entrevista
   * (avaliar conversa de outra pessoa não é opinião, é ruído) e o mesmo
   * entrevistador reavalia editando a própria linha, em vez de criar a segunda.
   */
  async criarFeedback(entrevistaId: string, dto: any, autorId: string) {
    const entrevista = await this.exigirEntrevista(entrevistaId);
    const data = parseInput(FeedbackDeEntrevistaSchema, dto);

    const entrevistadores = await this.prisma.interviewInterviewer.findMany({
      where: { interviewId: entrevistaId },
      select: { userId: true },
    });
    if (!entrevistadores.some((e) => e.userId === autorId)) {
      throw new BadRequestException('Só quem entrevistou pode avaliar esta entrevista');
    }

    const dados = {
      score:          data.score,
      strengths:      data.strengths,
      risks:          data.risks,
      recommendation: data.recommendation,
    };
    return this.prisma.interviewFeedback.upsert({
      where: { interviewId_authorId: { interviewId: entrevista.id, authorId: autorId } },
      create: { interviewId: entrevista.id, authorId: autorId, ...dados },
      update: dados,
      include: { author: { select: { id: true, name: true, initials: true } } },
    });
  }

  private async exigirEntrevista(id: string) {
    const entrevista = await this.prisma.interview.findUnique({ where: { id }, select: { id: true } });
    if (!entrevista) throw new NotFoundException('Entrevista não encontrada');
    return entrevista;
  }

  private async exigirVaga(id: string) {
    const vaga = await this.prisma.hiringRole.findUnique({ where: { id }, select: { id: true } });
    if (!vaga) throw new NotFoundException('Vaga não encontrada');
    return vaga;
  }

  private async exigirCandidato(id: string) {
    const candidato = await this.prisma.candidate.findUnique({ where: { id }, select: { id: true } });
    if (!candidato) throw new NotFoundException('Candidato não encontrado');
    return candidato;
  }

  /**
   * Pulse: pesquisa mais recente, últimos kudos e os agregados que a tela mostra.
   *
   * Tudo sai das tabelas que existem (`PulseSurvey`, `Kudos`, `User`). O que não
   * tem fonte — categoria do kudo e reação — vem `null`, e a tela mostra
   * "indisponível" em vez de número inventado (#416).
   */
  async getPulse() {
    const agora   = new Date();
    const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);

    const [survey, kudos, kudosDoMes, pessoasTotal] = await Promise.all([
      this.prisma.pulseSurvey.findFirst({ orderBy: { createdAt: 'desc' } }),
      this.prisma.kudos.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          giver:    { select: { id: true, name: true } },
          receiver: { select: { id: true, name: true } },
        },
      }),
      this.prisma.kudos.findMany({
        where: { createdAt: { gte: inicioMes } },
        select: { toId: true, categoria: true },
      }),
      this.prisma.user.count({ where: { accountStatus: 'active' } }),
    ]);

    const porPessoa = new Map<string, number>();
    for (const k of kudosDoMes) porPessoa.set(k.toId, (porPessoa.get(k.toId) ?? 0) + 1);

    const topo = [...porPessoa.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, total]) => ({ id, total }));

    const pessoasDoTopo = topo.length
      ? await this.prisma.user.findMany({
          where: { id: { in: topo.map(t => t.id) } },
          select: { id: true, name: true, initials: true },
        })
      : [];

    const topReconhecidos = topo.map(t => {
      const pessoa = pessoasDoTopo.find(p => p.id === t.id);
      return { id: t.id, nome: pessoa?.name ?? '—', iniciais: pessoa?.initials ?? '', kudos: t.total };
    });

    // Pulse é anônimo por desenho: com menos de três respondentes o número
    // identifica quem respondeu, então ele não sai (#158 §7). O que identifica a
    // pesquisa — semana, ano, quantos responderam — continua.
    const publica = (survey?.responseCount ?? 0) >= MIN_RESPONDENTES_PULSE;
    const pesquisa = survey === null ? null : {
      ...survey,
      satisfaction: publica ? survey.satisfaction : null,
      workload:     publica ? survey.workload     : null,
      recognition:  publica ? survey.recognition  : null,
      alignment:    publica ? survey.alignment    : null,
    };

    return {
      survey: pesquisa,
      kudos,
      agregados: {
        /** Kudos dados no mês corrente. */
        totalMes: kudosDoMes.length,
        /** Quantas pessoas diferentes receberam kudo no mês. */
        pessoasReconhecidas: porPessoa.size,
        /** Pessoas ativas na empresa, para a razão "x de y". */
        pessoasTotal,
        /** Top 5 de quem mais recebeu kudo no mês. */
        topReconhecidos,
        /** Saúde do time = satisfação da última pesquisa (0–100). Sem pesquisa, ou
         * com respondentes de menos, é null. */
        saude: publica ? (survey?.satisfaction ?? null) : null,
        /** Kudos do mês por categoria (#1129). Kudo sem categoria fica fora:
         * nada de "outros" inventado. */
        categoriasMes: contarKudosPorCategoria(kudosDoMes),
        /** Não existe tabela de reação a kudo: null. */
        reacoesEnviadas: null,
      },
    };
  }

  async createKudos(giverId: string, dto: { toId: string; message: string; categoria?: string | null }) {
    const dados = parseInput(KudoSchema, dto);
    return this.prisma.kudos.create({
      data: { giverId, toId: dados.toId, message: dados.message, categoria: dados.categoria ?? null },
    });
  }
}