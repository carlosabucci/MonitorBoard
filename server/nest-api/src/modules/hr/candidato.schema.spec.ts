import { CandidatoSchema, EntrevistaSchema, EtapaDoCandidatoSchema } from './candidato.schema';

/**
 * As regras do candidato (#963).
 *
 * O que os casos prendem, além do formato: o e-mail chega em minúsculas (a
 * unicidade da vaga é sensível a caixa), recusa sem motivo não passa, e
 * entrevista sem entrevistador não existe.
 */
describe('candidato, etapa e entrevista (#963)', () => {
  /** Mensagens de erro por campo, juntas com ` | `, como em `vaga.schema.spec`. */
  function erros(schema: { safeParse: (v: unknown) => any }, entrada: unknown): Record<string, string> {
    const resultado = schema.safeParse(entrada);
    if (resultado.success) return {};

    const porCampo: Record<string, string[]> = {};
    for (const problema of resultado.error.issues) {
      const campo = problema.path.join('.') || '(raiz)';
      porCampo[campo] = [...(porCampo[campo] ?? []), problema.message];
    }
    return Object.fromEntries(Object.entries(porCampo).map(([campo, lista]) => [campo, lista.join(' | ')]));
  }

  const candidato = { name: 'Ana Ribeiro', email: 'ana@exemplo.com' };

  describe('candidato', () => {
    it('aceita o mínimo e preenche origem e consentimento', () => {
      const resultado = CandidatoSchema.parse(candidato);
      expect(resultado.source).toBe('site');
      expect(resultado.consent).toBe(false);
    });

    it('grava o e-mail em minúsculas e sem espaços nas pontas', () => {
      const resultado = CandidatoSchema.parse({ ...candidato, email: '  Ana.Ribeiro@Exemplo.COM ' });
      expect(resultado.email).toBe('ana.ribeiro@exemplo.com');
    });

    it('recusa e-mail sem formato de e-mail', () => {
      expect(erros(CandidatoSchema, { ...candidato, email: 'ana' }).email).toContain('E-mail do candidato inválido');
    });

    it('recusa origem fora da lista', () => {
      expect(erros(CandidatoSchema, { ...candidato, source: 'instagram' }).source).toContain('Invalid');
    });

    it('recusa link que não começa com http', () => {
      expect(erros(CandidatoSchema, { ...candidato, linkedinUrl: 'linkedin.com/in/ana' }).linkedinUrl)
        .toContain('http://');
    });
  });

  describe('etapa', () => {
    it('aceita mover para entrevista com nota', () => {
      const resultado = EtapaDoCandidatoSchema.parse({ stage: 'interview', note: 'Marcada para terça' });
      expect(resultado.stage).toBe('interview');
    });

    it('recusa etapa fora do funil', () => {
      expect(erros(EtapaDoCandidatoSchema, { stage: 'contratado' }).stage).toContain('Invalid');
    });

    it('recusa recusa sem motivo', () => {
      expect(erros(EtapaDoCandidatoSchema, { stage: 'rejected' }).rejectedReason).toContain('motivo da recusa');
    });

    it('aceita recusa com motivo', () => {
      const resultado = EtapaDoCandidatoSchema.parse({ stage: 'rejected', rejectedReason: 'Sem aderência à vaga' });
      expect(resultado.rejectedReason).toBe('Sem aderência à vaga');
    });
  });

  describe('entrevista', () => {
    const entrevista = {
      scheduledAt: '2027-01-05T14:00:00.000Z',
      interviewerIds: ['6f1c0f3e-1f0a-4b8e-9a3d-2b7c9d0e4f11'],
    };

    it('preenche duração e tipo quando não vêm', () => {
      const resultado = EntrevistaSchema.parse(entrevista);
      expect(resultado.durationMin).toBe(60);
      expect(resultado.kind).toBe('entrevista');
    });

    it('recusa entrevista sem entrevistador', () => {
      expect(erros(EntrevistaSchema, { ...entrevista, interviewerIds: [] }).interviewerIds)
        .toContain('quem entrevista');
    });

    it('recusa entrevistador que não é id', () => {
      // O erro do item do array cai no caminho `interviewerIds.0`, não no campo
      // inteiro: é assim que o zod aponta qual elemento está errado.
      expect(erros(EntrevistaSchema, { ...entrevista, interviewerIds: ['ana'] })['interviewerIds.0'])
        .toContain('entrevistador inválido');
    });

    it('recusa entrevista curta demais e data solta', () => {
      const problemas = erros(EntrevistaSchema, { ...entrevista, durationMin: 5, scheduledAt: '05/01/2027' });
      expect(problemas.durationMin).toContain('15 minutos');
      expect(problemas.scheduledAt).toContain('data da entrevista');
    });
  });
});
