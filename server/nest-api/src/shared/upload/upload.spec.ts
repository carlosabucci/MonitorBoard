import { BadRequestException } from '@nestjs/common';
import { filtroDeArquivo, LIMITE_UPLOAD_BYTES, TIPOS_DE_ARQUIVO } from './upload';

describe('upload (#838)', () => {
  it('o teto é 10 MB e a lista branca tem os tipos do produto', () => {
    expect(LIMITE_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
    expect(TIPOS_DE_ARQUIVO).toEqual(expect.arrayContaining(['image/png', 'application/pdf', 'text/csv']));
  });

  it('aceita tipo da lista', () => {
    const aceitar = jest.fn();
    filtroDeArquivo()({}, { originalname: 'a.png', mimetype: 'image/png' }, aceitar);
    expect(aceitar).toHaveBeenCalledWith(null, true);
  });

  it('recusa tipo fora da lista com mensagem que diz o que é aceito', () => {
    const aceitar = jest.fn();
    filtroDeArquivo()({}, { originalname: 'a.exe', mimetype: 'application/x-msdownload' }, aceitar);

    const [erro] = aceitar.mock.calls[0];
    expect(erro).toBeInstanceOf(BadRequestException);
    expect(erro.message).toContain('application/x-msdownload');
    expect(erro.message).toContain('image/png');
  });

  it('aceita lista própria, para a rota que só quer imagem', () => {
    const aceitar = jest.fn();
    filtroDeArquivo(['image/png'])({}, { originalname: 'a.pdf', mimetype: 'application/pdf' }, aceitar);
    expect(aceitar.mock.calls[0][0]).toBeInstanceOf(BadRequestException);
  });
});
