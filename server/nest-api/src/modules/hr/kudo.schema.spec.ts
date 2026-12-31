import { CATEGORIAS_DE_KUDO, KudoSchema, contarKudosPorCategoria } from './kudo.schema';

/**
 * Categoria do kudo (#1129), no formato e na contagem.
 *
 * A lista é fechada e é a mesma do web: um valor novo aqui sem a tela saber
 * escrever vira pílula vazia, e um valor a menos some do filtro.
 */
describe('categoria do kudo (#1129)', () => {
  const kudo = { toId: '00000000-0000-4000-8000-000000000000', message: 'Valeu!' };

  it('aceita kudo sem categoria', () => {
    const resultado = KudoSchema.safeParse(kudo);
    expect(resultado.success).toBe(true);
  });

  it('aceita as seis categorias da lista', () => {
    for (const categoria of CATEGORIAS_DE_KUDO) {
      // O `expect` do Jest não aceita mensagem: o nome da categoria vai no valor
      // comparado, senão a falha não diz qual das seis quebrou.
      expect({ categoria, ok: KudoSchema.safeParse({ ...kudo, categoria }).success }).toEqual({ categoria, ok: true });
    }
  });

  it('recusa categoria fora da lista, em vez de gravar texto livre', () => {
    const resultado = KudoSchema.safeParse({ ...kudo, categoria: 'outros' });
    expect(resultado.success).toBe(false);
  });

  it('recusa mensagem vazia e destinatário que não é id', () => {
    expect(KudoSchema.safeParse({ ...kudo, message: '   ' }).success).toBe(false);
    expect(KudoSchema.safeParse({ ...kudo, toId: 'ana' }).success).toBe(false);
  });

  describe('contarKudosPorCategoria', () => {
    it('conta por categoria e deixa de fora quem não tem', () => {
      const contagem = contarKudosPorCategoria([
        { categoria: 'inovacao' },
        { categoria: 'inovacao' },
        { categoria: 'apoio' },
        { categoria: null },
        { categoria: null },
      ]);

      expect(contagem).toEqual([
        { categoria: 'inovacao', kudos: 2 },
        { categoria: 'apoio', kudos: 1 },
      ]);
    });

    it('ignora categoria desconhecida em vez de criar um grupo novo', () => {
      const contagem = contarKudosPorCategoria([{ categoria: 'outros' }, { categoria: 'apoio' }]);
      expect(contagem).toEqual([{ categoria: 'apoio', kudos: 1 }]);
    });

    it('sem kudo com categoria, a lista é vazia (não é nula)', () => {
      expect(contarKudosPorCategoria([{ categoria: null }])).toEqual([]);
      expect(contarKudosPorCategoria([])).toEqual([]);
    });

    it('desempata pelo nome, para a ordem não dançar entre requisições', () => {
      const contagem = contarKudosPorCategoria([
        { categoria: 'qualidade' },
        { categoria: 'apoio' },
      ]);
      expect(contagem.map((c) => c.categoria)).toEqual(['apoio', 'qualidade']);
    });
  });
});
