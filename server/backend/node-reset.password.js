/**
 * Reset de senha por linha de comando (uso administrativo).
 *
 *   node node-reset.password.js <email> <nova-senha>
 *
 * Sem argumentos, o script pede os dados pelo terminal.
 * Requer DATABASE_URL configurada no .env.
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const readline = require('readline/promises');

const prisma = new PrismaClient();

function usage() {
  console.error('Uso: node node-reset.password.js <email> <nova-senha>');
  process.exit(1);
}

async function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim();
}

async function main() {
  let [, , email, password] = process.argv;

  if (!email) email = await ask('E-mail do usuário: ');
  if (!password) password = await ask('Nova senha: ');
  if (!email || !password) usage();

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`Usuário não encontrado: ${email}`);
    process.exit(1);
  }

  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 12);
  const hash = await bcrypt.hash(password, rounds);

  await prisma.user.update({
    where: { email },
    data: { passwordHash: hash, refreshToken: null, refreshTokenExp: null },
  });

  console.log(`Senha redefinida para ${user.name} (${user.email}) — role: ${user.roleName}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
