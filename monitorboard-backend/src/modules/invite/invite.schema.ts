import { z } from 'zod';

const strongPassword = z
  .string()
  .min(8, 'Minimo 8 caracteres')
  .max(128, 'Maximo 128 caracteres')
  .regex(/[A-Z]/, 'Necessario letra maiuscula')
  .regex(/[a-z]/, 'Necessario letra minuscula')
  .regex(/[0-9]/, 'Necessario numero')
  .regex(/[^A-Za-z0-9]/, 'Necessario caractere especial')
  .refine(v => !/\s/.test(v), 'Senha nao pode conter espacos');

export const LoginSchema = z.object({
  email:    z.string().email('Email invalido').toLowerCase().max(254),
  password: z.string().min(1, 'Senha obrigatoria').max(128),
});

export const RegisterSchema = z.object({
  name: z
    .string()
    .min(2, 'Nome deve ter pelo menos 2 caracteres')
    .max(100)
    .regex(/^[\p{L}\s'-]+$/u, 'Nome contem caracteres invalidos'),
  email:      z.string().email('Email invalido').toLowerCase().max(254),
  password:   strongPassword,
  inviteCode: z
    .string()
    .min(1, 'Codigo de convite obrigatorio')
    .max(64)
    .regex(/^[A-Za-z]{4}-\d{4}$/, 'Formato invalido. Esperado: ABCD-1234'),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1).max(512),
});

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword:     strongPassword,
  })
  .refine(d => d.currentPassword !== d.newPassword, {
    message: 'Nova senha deve ser diferente da atual',
    path: ['newPassword'],
  });

export const ForgotPasswordSchema = z.object({
  email: z.string().email().toLowerCase().max(254),
});

export const ResetPasswordSchema = z.object({
  token:       z.string().uuid('Token invalido'),
  newPassword: strongPassword,
});

export const Verify2FASchema = z.object({
  token: z
    .string()
    .length(6, 'Token deve ter 6 digitos')
    .regex(/^\d{6}$/, 'Token deve conter apenas digitos'),
});

export const GenerateInviteSchema = z.object({
  expiresInHours: z
    .number()
    .int()
    .min(1, 'Mínimo de 1 hora')
    .max(720, 'Máximo de 720 horas (30 dias)')
    .default(48),
  note: z.string().max(255).optional(),
});

export const RevokeInviteSchema = z.object({
  code: z
    .string()
    .min(1, 'Código obrigatório')
    .regex(/^[A-Za-z]{4}-\d{4}$/, 'Formato inválido. Esperado: ABCD-1234')
    .transform(v => v.toUpperCase()),
});

export type GenerateInviteDto = z.infer<typeof GenerateInviteSchema>;
export type RevokeInviteDto   = z.infer<typeof RevokeInviteSchema>;
export type LoginDto          = z.infer<typeof LoginSchema>;
export type RegisterDto       = z.infer<typeof RegisterSchema>;
export type RefreshTokenDto   = z.infer<typeof RefreshTokenSchema>;
export type ChangePasswordDto = z.infer<typeof ChangePasswordSchema>;
export type ForgotPasswordDto = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordDto  = z.infer<typeof ResetPasswordSchema>;
export type Verify2FADto      = z.infer<typeof Verify2FASchema>;

