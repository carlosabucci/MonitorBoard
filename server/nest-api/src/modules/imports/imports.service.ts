import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { hashPassword } from '../../shared/utils/bcrypt';
import {
  ImportarEquipeDto,
  ImportarTarefasDto,
  LinhaDePessoaSchema,
  LinhaDeTarefaSchema,
  type ErroDaLinhaDto,
} from './dto/import.dto';

/** As iniciais que o avatar usa: primeira e última palavra do nome. */
function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1]![0] : "";
  return `${primeira}${ultima}`.toUpperCase() || "??";
}

/** Código de convite no mesmo formato do resto do sistema: `ABCD-1234`. */
function codigoDeConvite(): string {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const numeros = "0123456789";
  const sorteia = (fonte: string, quantidade: number) =>
    Array.from({ length: quantidade }, () => fonte[Math.floor(Math.random() * fonte.length)]).join("");
  return `${sorteia(letras, 4)}-${sorteia(numeros, 4)}`;
}

/** Senha que ninguém sabe: a pessoa só entra depois de definir a própria. */
async function senhaImpossivel(): Promise<string> {
  return hashPassword(`${randomUUID()}${randomUUID()}`);
}

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Importa pessoas.
   *
   * Chave da duplicata é o e-mail, que é único no banco. No modo `atualizar`,
   * o que muda de uma pessoa existente é **nome e área** — nunca o cargo: cargo
   * dá permissão, e importação de planilha não é lugar de conceder permissão.
   */
  async importarEquipe(dto: ImportarEquipeDto, autorId: string) {
    const erros: ErroDaLinhaDto[] = [];
    const validas: { linha: number; nome: string; email: string; dept?: string }[] = [];

    dto.linhas.forEach((cru, indice) => {
      const linha = indice + 2; // 1 é o cabeçalho
      const resultado = LinhaDePessoaSchema.safeParse(cru);
      if (!resultado.success) {
        for (const problema of resultado.error.issues) {
          erros.push({ linha, campo: String(problema.path[0] ?? ""), motivo: problema.message });
        }
        return;
      }
      validas.push({ linha, ...resultado.data });
    });

    const emails = validas.map((v) => v.email);
    const existentes = emails.length
      ? await this.prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } })
      : [];
    const porEmail = new Map(existentes.map((u) => [u.email, u.id]));

    const novas: typeof validas = [];
    const atualizacoes: typeof validas = [];
    const puladas: number[] = [];
    const vistas = new Set<string>();

    for (const linha of validas) {
      const jaNoArquivo = vistas.has(linha.email);
      vistas.add(linha.email);
      const existe = porEmail.has(linha.email);

      if (jaNoArquivo) {
        puladas.push(linha.linha);
        erros.push({ linha: linha.linha, campo: "email", motivo: "E-mail repetido dentro do próprio arquivo." });
        continue;
      }
      if (!existe) {
        novas.push(linha);
      } else if (dto.modo === "atualizar") {
        atualizacoes.push(linha);
      } else {
        puladas.push(linha.linha);
      }
    }

    const convites: { linha: number; code: string }[] = [];

    // Uma transação para o lote: o que validou entra junto, ou não entra nada.
    await this.prisma.$transaction(async (tx) => {
      for (const linha of novas) {
        const criado = await tx.user.create({
          data: {
            email: linha.email,
            name: linha.nome,
            initials: iniciais(linha.nome),
            dept: linha.dept ?? "",
            passwordHash: await senhaImpossivel(),
            roleName: "pending",
            emailVerified: false,
          },
          select: { id: true },
        });

        if (dto.convidar) {
          const codigo = codigoDeConvite();
          const expira = new Date(Date.now() + 48 * 60 * 60 * 1000);
          await tx.inviteCode.create({
            data: { code: codigo, expiresAt: expira, note: linha.email, createdById: autorId },
          });
          convites.push({ linha: linha.linha, code: codigo });
        }

        await tx.auditLog.create({
          data: {
            userId: autorId,
            action: "user_create",
            resource: "User",
            resourceId: criado.id,
            newValue: { email: linha.email, origem: "importacao" },
          },
        });
      }

      for (const linha of atualizacoes) {
        await tx.user.update({
          where: { email: linha.email },
          data: { name: linha.nome, initials: iniciais(linha.nome), ...(linha.dept ? { dept: linha.dept } : {}) },
        });
      }
    });

    return {
      criados: novas.length,
      atualizados: atualizacoes.length,
      pulados: puladas.length,
      erros,
      ...(dto.convidar ? { convites } : {}),
    };
  }

  /**
   * Importa tarefas.
   *
   * Chave da duplicata é título + projeto: a mesma tarefa em projetos
   * diferentes é tarefa diferente, e título sozinho repetiria demais.
   */
  async importarTarefas(dto: ImportarTarefasDto, autorId: string) {
    const erros: ErroDaLinhaDto[] = [];
    const validas: {
      linha: number;
      titulo: string;
      projeto?: string;
      responsavel?: string;
      prazo?: string;
      prioridade?: string;
      status?: string;
    }[] = [];

    dto.linhas.forEach((cru, indice) => {
      const linha = indice + 2;
      const resultado = LinhaDeTarefaSchema.safeParse(cru);
      if (!resultado.success) {
        for (const problema of resultado.error.issues) {
          erros.push({ linha, campo: String(problema.path[0] ?? ""), motivo: problema.message });
        }
        return;
      }
      validas.push({ linha, ...resultado.data });
    });

    const nomesDeProjeto = [...new Set(validas.map((v) => v.projeto).filter((p): p is string => !!p))];
    const emails = [...new Set(validas.map((v) => v.responsavel).filter((e): e is string => !!e))];

    const [projetos, pessoas] = await Promise.all([
      nomesDeProjeto.length
        ? this.prisma.project.findMany({ where: { name: { in: nomesDeProjeto }, deletedAt: null }, select: { id: true, name: true } })
        : [],
      emails.length ? this.prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } }) : [],
    ]);

    const projetoPorNome = new Map<string, string>(projetos.map((p): [string, string] => [p.name.toLowerCase(), p.id]));
    const pessoaPorEmail = new Map<string, string>(pessoas.map((p): [string, string] => [p.email, p.id]));

    const novas: typeof validas = [];
    const puladas: number[] = [];
    const vistas = new Set<string>();

    for (const linha of validas) {
      const projetoId = linha.projeto ? projetoPorNome.get(linha.projeto.toLowerCase()) : undefined;
      if (linha.projeto && !projetoId) {
        erros.push({ linha: linha.linha, campo: "projeto", motivo: `Projeto "${linha.projeto}" não existe.` });
        continue;
      }
      if (linha.responsavel && !pessoaPorEmail.has(linha.responsavel)) {
        erros.push({ linha: linha.linha, campo: "responsavel", motivo: `Ninguém com o e-mail "${linha.responsavel}".` });
        continue;
      }

      const chave = `${linha.titulo.toLowerCase()}|${projetoId ?? ""}`;
      if (vistas.has(chave)) {
        puladas.push(linha.linha);
        erros.push({ linha: linha.linha, campo: "titulo", motivo: "Mesmo título no mesmo projeto, dentro do arquivo." });
        continue;
      }
      vistas.add(chave);
      novas.push(linha);
    }

    // Duplicata contra o banco: mesma chave já existindo vira pulo (ou nada,
    // no modo `atualizar`: tarefa não se sobrescreve em lote — o histórico é
    // dela, e apagar o que já foi feito não é importar).
    const existentes = novas.length === 0 ? [] : await this.prisma.task.findMany({
      where: {
        deletedAt: null,
        OR: novas.map((linha) => ({
          title: linha.titulo,
          projectId: linha.projeto ? (projetoPorNome.get(linha.projeto.toLowerCase()) ?? null) : null,
        })),
      },
      select: { title: true, projectId: true },
    });
    const chavesExistentes = new Set(existentes.map((t) => `${t.title.toLowerCase()}|${t.projectId ?? ""}`));

    const paraCriar = novas.filter((linha) => {
      const projetoId = linha.projeto ? projetoPorNome.get(linha.projeto.toLowerCase()) : undefined;
      const chave = `${linha.titulo.toLowerCase()}|${projetoId ?? ""}`;
      if (chavesExistentes.has(chave)) {
        puladas.push(linha.linha);
        return false;
      }
      return true;
    });

    await this.prisma.$transaction(async (tx) => {
      for (const linha of paraCriar) {
        await tx.task.create({
          data: {
            title: linha.titulo,
            creatorId: autorId,
            assigneeId: linha.responsavel ? (pessoaPorEmail.get(linha.responsavel) ?? null) : null,
            projectId: linha.projeto ? (projetoPorNome.get(linha.projeto.toLowerCase()) ?? null) : null,
            dueDate: linha.prazo ? new Date(`${linha.prazo}T12:00:00Z`) : null,
            ...(linha.prioridade ? { priority: linha.prioridade as never } : {}),
            ...(linha.status ? { status: linha.status as never } : {}),
          },
        });
      }
    });

    return { criados: paraCriar.length, atualizados: 0, pulados: puladas.length, erros };
  }

  /** O lote vazio é erro de quem chamou, não sucesso silencioso. */
  conferirLote(linhas: unknown[]): void {
    if (!Array.isArray(linhas) || linhas.length === 0) {
      throw new BadRequestException("Nenhuma linha para importar.");
    }
  }
}
