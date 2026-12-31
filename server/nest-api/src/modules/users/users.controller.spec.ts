import type { UsersService } from './users.service';
import { UsersController } from './users.controller';

describe('UsersController — DELETE /users/me', () => {
  it('usa o usuário do token e o IP da requisição, sem id vindo do cliente', async () => {
    const service = { deleteOwnAccount: jest.fn().mockResolvedValue({ message: 'Conta removida' }) };
    const controller = new UsersController(service as unknown as UsersService);

    await expect(controller.deleteOwnAccount('u1', '203.0.113.9')).resolves.toEqual({
      message: 'Conta removida',
    });
    expect(service.deleteOwnAccount).toHaveBeenCalledWith('u1', '203.0.113.9');
    expect(controller.deleteOwnAccount.length).toBe(2);
  });
});
