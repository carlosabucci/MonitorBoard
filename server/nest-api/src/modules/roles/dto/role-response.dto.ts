import { ApiProperty } from '@nestjs/swagger';

/** Um cargo e o que ele pode fazer (#837). */
export class CargoRespostaDto {
  @ApiProperty({ example: 'owner', description: 'A chave do cargo; é o que vai no `roleName` do usuário.' })
  key: string;

  @ApiProperty({ example: 'Proprietário' })
  label: string;

  @ApiProperty({ example: 'var(--purple)' })
  color: string;

  @ApiProperty({ type: [String], example: ['manage:users', 'view:finance_reports'], description: 'Permissões do cargo.' })
  permissions: string[];
}

/** `GET /roles/:roleName/check/:permission`. */
export class PermissaoConcedidaRespostaDto {
  @ApiProperty({ example: 'manager' })
  roleName: string;

  @ApiProperty({ example: 'view:finance_reports' })
  permission: string;

  @ApiProperty({ example: true })
  allowed: boolean;
}
