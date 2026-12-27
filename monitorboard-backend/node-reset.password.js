const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

const EMAIL       = 'usuario@empresa.com'; // <- altere aqui
const NOVA_SENHA  = 'troque-esta-senha';         // <- altere aqui

async function main() {
  const user = await prisma.user.findUnique({ where: { email: EMAIL } });

  if (!user) {
    console.error(`Usuário não encontrado: ${EMAIL}`);
    process.exit(1);
  }

  console.log(`Usuário encontrado: ${user.name} (${user.email}) — role: ${user.roleName}`);

  const hash = await bcrypt.hash(NOVA_SENHA, 12);

  await prisma.user.update({
    where: { email: EMAIL },
    data:  { passwordHash: hash, refreshToken: null, refreshTokenExp: null },
  });

  console.log('Senha resetada com sucesso!');
  console.log(`Nova senha: ${NOVA_SENHA}`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());