// `bcrypt` nativo, e não `bcryptjs`: o hash em JS puro segura o event loop por
// ~260 ms medidos e a API inteira espera — um login congela as outras rotas
// (auditoria P1/S1). O nativo roda no thread pool do libuv. O formato do hash é
// o mesmo (`$2b$`), então o que já está gravado continua válido.
import * as bcrypt from 'bcrypt';

export async function hashPassword(password: string, rounds = 12): Promise<string> {
  return bcrypt.hash(password, rounds);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (password.length < 8)       return { valid: false, reason: 'Mínimo 8 caracteres' };
  if (!/[A-Z]/.test(password))   return { valid: false, reason: 'Necessário letra maiúscula' };
  if (!/[a-z]/.test(password))   return { valid: false, reason: 'Necessário letra minúscula' };
  if (!/[0-9]/.test(password))   return { valid: false, reason: 'Necessário número' };
  if (!/[^A-Za-z0-9]/.test(password)) return { valid: false, reason: 'Necessário caractere especial' };
  return { valid: true };
}
