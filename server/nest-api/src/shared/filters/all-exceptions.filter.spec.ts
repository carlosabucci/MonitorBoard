import { ArgumentsHost, BadRequestException, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

/**
 * Um filtro global só, com o formato que o app lê (auditoria S8).
 *
 * Dois `@Catch()` globais se anulavam: o Nest usa o primeiro que casa, então o
 * filtro que logava stack e mapeava Prisma nunca rodava. O teste prende o que o
 * app consome (`message`, `requestId`) e o que o log precisa (stack do erro não
 * tratado).
 */
function hospedeiro(res: Record<string, unknown>, req: Record<string, unknown>): ArgumentsHost {
  return {
    switchToHttp: () => ({
      getResponse: () => res,
      getRequest: () => req,
    }),
  } as unknown as ArgumentsHost;
}

function respostaFalsa() {
  const res: Record<string, unknown> = { status: undefined, corpo: undefined };
  res.status = (codigo: number) => { res.status = codigo; return res; };
  res.json = (corpo: unknown) => { res.corpo = corpo; return res; };
  return res;
}

describe('AllExceptionsFilter', () => {
  const filtro = new AllExceptionsFilter();

  it('responde HttpException no formato do app', () => {
    const res = respostaFalsa();
    filtro.catch(new BadRequestException('title: Required'), hospedeiro(res, { requestId: 'req-1' }));

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.corpo).toEqual({ message: 'title: Required', requestId: 'req-1' });
  });

  it('mapeia P2002 do Prisma em 409', () => {
    const res = respostaFalsa();
    const erro = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    jest.spyOn(filtro['logger'], 'error').mockImplementation(() => undefined);

    filtro.catch(erro, hospedeiro(res, { requestId: 'req-2' }));

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.corpo).toMatchObject({ message: 'Registro já existe com estes dados', requestId: 'req-2' });
  });

  it('erro não tratado vira 500 e entra no log com stack', () => {
    const res = respostaFalsa();
    const erro = new Error('caiu');
    const log = jest.spyOn(filtro['logger'], 'error').mockImplementation(() => undefined);

    filtro.catch(erro, hospedeiro(res, { requestId: 'req-3' }));

    expect(res.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(res.corpo).toMatchObject({ message: 'Erro interno do servidor', requestId: 'req-3' });
    expect(log).toHaveBeenCalledWith('caiu', erro.stack);
  });
});
