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

// Segunda etapa do registro: pendingToken (JWT) + código de 6 dígitos recebido por email
export const VerifyRegisterSchema = z.object({
  pendingToken: z.string().min(1, 'Token obrigatorio').max(1024),
  code: z
    .string()
    .length(6, 'Codigo deve ter 6 digitos')
    .regex(/^\d{6}$/, 'Codigo deve conter apenas digitos'),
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

export type LoginDto            = z.infer<typeof LoginSchema>;
export type RegisterDto         = z.infer<typeof RegisterSchema>;
export type VerifyRegisterDto   = z.infer<typeof VerifyRegisterSchema>;
export type RefreshTokenDto     = z.infer<typeof RefreshTokenSchema>;
export type ChangePasswordDto   = z.infer<typeof ChangePasswordSchema>;
export type ForgotPasswordDto   = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordDto    = z.infer<typeof ResetPasswordSchema>;
export type Verify2FADto        = z.infer<typeof Verify2FASchema>;