import { CamposDaVagaAtualizacaoSchema, CamposDaVagaSchema } from './vaga.schema';

/**
 * As regras da vaga (#952), no formato e no conjunto.
 *
 * Cada caso falha pelo motivo certo, não só "falhou": a mensagem é o que o app
 * mostra no campo, e uma recusa genérica manda o usuário adivinhar.
 */
describe('campos da vaga (#952)', () => {
  const base = { title: 'Vaga', dept: 'Engenharia' };

  /**
   * Mensagens de erro por campo, juntas com ` | `.
   *
   * Um campo pode falhar em mais de uma regra ao mesmo tempo (um link sem
   * esquema não é http **nem** URL válida), e juntar as mensagens é o que deixa
   * a conferência olhar o motivo em vez de qual regra rodou por último.
   */
  function erros(entrada: unknown): Record<string, string> {
    const resultado = CamposDaVagaSchema.safeParse(entrada);
    if (resultado.success) return {};

    const porCampo: Record<string, string[]> = {};
    for (const problema of resultado.error.issues) {
      const campo = problema.path.join('.') || '(raiz)';
      porCampo[campo] = [...(porCampo[campo] ?? []), problema.message];
    }
    return Object.fromEntries(Object.entries(porCampo).map(([campo, lista]) => [campo, lista.join(' | ')]));
  }

  it('aceita vaga do Brasil com contrato CLT e valor fixo', () => {
    const resultado = CamposDaVagaSchema.safeParse({
      ...base,
      linkVaga: 'https://exemplo.com/vagas/123',
      pais: 'br',
      regiao: 'SP',
      tipoContrato: 'CLT',
      remuneracaoMin: 5000,
      moeda: 'brl',
      periodoRemuneracao: 'mes',
    });

    expect(resultado.success).toBe(true);
    if (!resultado.success) throw new Error(JSON.stringify(resultado.error.issues));
    // País, contrato e moeda entram normalizados: a coluna não guarda `br`, `CLT` e `brl`.
    expect(resultado.data).toMatchObject({ pais: 'BR', tipoContrato: 'clt', moeda: 'BRL' });
  });

  it('aceita faixa com máximo maior que o mínimo', () => {
    const resultado = CamposDaVagaSchema.safeParse({
      ...base,
      pais: 'US',
      tipoContrato: 'w2',
      remuneracaoMin: 90000,
      remuneracaoMax: 120000,
      moeda: 'USD',
      periodoRemuneracao: 'ano',
    });

    expect(resultado.success).toBe(true);
  });

  it('recusa contrato que não existe no país, dizendo quais existem', () => {
    const mensagens = erros({ ...base, pais: 'US', tipoContrato: 'clt' });

    expect(mensagens.tipoContrato).toContain('clt não existe para US');
    expect(mensagens.tipoContrato).toContain('w2');
  });

  it('recusa país sem lista de contratos', () => {
    const mensagens = erros({ ...base, pais: 'XX', tipoContrato: 'clt' });
    expect(mensagens.pais).toContain('pais sem lista de contratos definida');
  });

  it('recusa contrato sem país', () => {
    const mensagens = erros({ ...base, tipoContrato: 'clt' });
    expect(mensagens.pais).toContain('informe o país');
  });

  it('recusa faixa invertida', () => {
    const mensagens = erros({
      ...base,
      remuneracaoMin: 8000,
      remuneracaoMax: 5000,
      moeda: 'BRL',
      periodoRemuneracao: 'mes',
    });

    expect(mensagens.remuneracaoMax).toContain('não pode ser menor que o mínimo');
  });

  it('recusa máximo sozinho', () => {
    const mensagens = erros({
      ...base,
      remuneracaoMax: 5000,
      moeda: 'BRL',
      periodoRemuneracao: 'mes',
    });

    expect(mensagens.remuneracaoMin).toContain('o máximo sozinho não forma faixa');
  });

  it('recusa valor sem moeda', () => {
    const mensagens = erros({ ...base, remuneracaoMin: 5000, periodoRemuneracao: 'mes' });
    expect(mensagens.moeda).toContain('informe a moeda');
  });

  it('recusa valor sem período', () => {
    const mensagens = erros({ ...base, remuneracaoMin: 5000, moeda: 'BRL' });
    expect(mensagens.periodoRemuneracao).toContain('informe o período');
  });

  it('recusa moeda sem valor', () => {
    const mensagens = erros({ ...base, moeda: 'BRL' });
    expect(mensagens.moeda).toContain('moeda sem valor');
  });

  it('recusa remuneração quebrada e negativa', () => {
    expect(erros({ ...base, remuneracaoMin: 5000.5, moeda: 'BRL', periodoRemuneracao: 'mes' }).remuneracaoMin)
      .toContain('unidade inteira');
    expect(erros({ ...base, remuneracaoMin: -1, moeda: 'BRL', periodoRemuneracao: 'mes' }).remuneracaoMin)
      .toContain('positiva');
  });

  it('recusa link que não é URL http(s)', () => {
    expect(erros({ ...base, linkVaga: 'linkedin.com/vagas/123' }).linkVaga).toContain('http');
    expect(erros({ ...base, linkVaga: 'javascript:alert(1)' }).linkVaga).toContain('http');
  });

  it('recusa região acima do tamanho da coluna', () => {
    expect(erros({ ...base, regiao: 'a'.repeat(61) }).regiao).toBeDefined();
  });

  it('na atualização, as mesmas regras valem para o que veio no corpo', () => {
    const ok = CamposDaVagaAtualizacaoSchema.safeParse({ pais: 'br', tipoContrato: 'pj' });
    expect(ok.success).toBe(true);

    const ruim = CamposDaVagaAtualizacaoSchema.safeParse({ pais: 'BR', tipoContrato: 'w2' });
    expect(ruim.success).toBe(false);

    const parcial = CamposDaVagaAtualizacaoSchema.safeParse({ remuneracaoMax: 9000 });
    expect(parcial.success).toBe(false);
  });

  it('aceita vaga remota sem cidade', () => {
    expect(CamposDaVagaSchema.safeParse({ ...base, modeloTrabalho: 'remoto' }).success).toBe(true);
  });

  it('recusa presencial e híbrido sem cidade', () => {
    expect(erros({ ...base, modeloTrabalho: 'presencial' }).cidade).toContain('precisa da cidade');
    expect(erros({ ...base, modeloTrabalho: 'hibrido' }).cidade).toContain('precisa da cidade');
  });

  it('aceita presencial com cidade', () => {
    const resultado = CamposDaVagaSchema.safeParse({
      ...base,
      modeloTrabalho: 'presencial',
      cidade: 'Londrina',
    });
    expect(resultado.success).toBe(true);
  });

  it('recusa modelo de trabalho e senioridade fora da lista', () => {
    expect(erros({ ...base, modeloTrabalho: 'home office' }).modeloTrabalho).toBeDefined();
    expect(erros({ ...base, senioridade: 'pleno-senior' }).senioridade).toBeDefined();
  });

  it('aceita senioridade da lista', () => {
    expect(CamposDaVagaSchema.safeParse({ ...base, senioridade: 'junior' }).success).toBe(true);
  });

  it('recusa mais de 12 requisitos e requisito acima de 80 caracteres', () => {
    const treze = Array.from({ length: 13 }, (_, i) => `requisito ${i}`);
    expect(erros({ ...base, requisitos: treze }).requisitos).toContain('12 requisitos');

    // O item com problema é reportado no caminho dele (`requisitos.0`), não no
    // campo inteiro: é esse caminho que o app usa para marcar o item na tela.
    const itemLongo = erros({ ...base, requisitos: ['a'.repeat(81)] });
    const mensagensDoItem = Object.entries(itemLongo)
      .filter(([campo]) => campo.startsWith('requisitos'))
      .map(([, mensagem]) => mensagem)
      .join(' | ');
    expect(mensagensDoItem).toContain('80 caracteres');
  });

  it('tira requisito repetido, mantendo a ordem digitada', () => {
    const resultado = CamposDaVagaSchema.safeParse({
      ...base,
      requisitos: ['Node.js', 'Postgres', 'Node.js', 'Redes'],
    });

    expect(resultado.success).toBe(true);
    if (!resultado.success) throw new Error(JSON.stringify(resultado.error.issues));
    expect(resultado.data.requisitos).toEqual(['Node.js', 'Postgres', 'Redes']);
  });

  it('vaga sem nenhum campo novo continua válida', () => {
    expect(CamposDaVagaSchema.safeParse(base).success).toBe(true);
  });
});
