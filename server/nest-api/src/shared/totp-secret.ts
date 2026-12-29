import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Cifra do segredo TOTP, no mesmo formato da API em Rust
 * (`server/backend/libs/auth/src/secrets.rs`), para as duas metades do produto
 * lerem o mesmo banco.
 *
 * O valor guardado é `enc:v1:` + base64(nonce de 12 bytes || texto cifrado ||
 * tag de 16 bytes), ChaCha20-Poly1305, e a chave é o SHA-256 do valor da
 * `TOTP_ENC_KEY`. Um segredo TOTP em texto claro no banco entrega o segundo
 * fator inteiro a quem ler o banco, então gravar em claro não é opção.
 */

/** Prefixo de tudo que já está cifrado. */
export const PREFIXO = 'enc:v1:';

/** Mínimo de caracteres da variável de ambiente, igual ao da API em Rust. */
export const MIN_CHAVE = 32;

const TAM_NONCE = 12;
const TAM_TAG = 16;

/** Não deu para cifrar ou abrir: é configuração do servidor, não erro de quem entra. */
export class SegredoTotpError extends Error {}

/**
 * Deriva a chave de 32 bytes do valor da variável de ambiente.
 *
 * Devolve `null` quando o valor não serve (ausente ou curto): quem chama responde
 * "2FA indisponível" em vez de gravar em claro.
 */
export function chaveDoAmbiente(valor: string | undefined): Buffer | null {
  const limpo = (valor ?? '').trim();
  if (limpo.length < MIN_CHAVE) return null;

  return createHash('sha256').update(limpo, 'utf8').digest();
}

/** Diz se o valor guardado já está cifrado. */
export function estaCifrado(guardado: string): boolean {
  return guardado.startsWith(PREFIXO);
}

/** Cifra o segredo e devolve o valor com o prefixo, como vai para o banco. */
export function cifrarSegredo(claro: string, chave: Buffer): string {
  try {
    const nonce = randomBytes(TAM_NONCE);
    const cifrador = createCipheriv('chacha20-poly1305', chave, nonce, { authTagLength: TAM_TAG });
    const cifrado = Buffer.concat([cifrador.update(claro, 'utf8'), cifrador.final()]);
    const junto = Buffer.concat([nonce, cifrado, cifrador.getAuthTag()]);

    return `${PREFIXO}${junto.toString('base64')}`;
  } catch {
    throw new SegredoTotpError('não foi possível cifrar o segredo de 2FA');
  }
}

/**
 * Abre o segredo guardado, que precisa estar cifrado.
 *
 * Valor sem o prefixo é o formato antigo em texto claro e **não abre**: aceitá-lo
 * manteria o segundo fator inteiro legível no banco. Quem tem linha antiga roda a
 * migração (`encrypt-totp`) ou recadastra o segundo fator; até lá a verificação
 * responde indisponível, igual à API em Rust.
 */
export function abrirSegredo(guardado: string, chave: Buffer): string {
  if (!estaCifrado(guardado)) {
    throw new SegredoTotpError('segredo de 2FA em texto claro: rode encrypt-totp ou recadastre o segundo fator');
  }

  try {
    const bytes = Buffer.from(guardado.slice(PREFIXO.length), 'base64');
    if (bytes.length <= TAM_NONCE) throw new SegredoTotpError('segredo de 2FA truncado');

    const nonce = bytes.subarray(0, TAM_NONCE);
    const tag = bytes.subarray(bytes.length - TAM_TAG);
    const cifrado = bytes.subarray(TAM_NONCE, bytes.length - TAM_TAG);

    const decifrador = createDecipheriv('chacha20-poly1305', chave, nonce, { authTagLength: TAM_TAG });
    decifrador.setAuthTag(tag);

    return Buffer.concat([decifrador.update(cifrado), decifrador.final()]).toString('utf8');
  } catch (erro) {
    if (erro instanceof SegredoTotpError) throw erro;

    throw new SegredoTotpError('o segredo de 2FA guardado não abre com a TOTP_ENC_KEY atual');
  }
}
