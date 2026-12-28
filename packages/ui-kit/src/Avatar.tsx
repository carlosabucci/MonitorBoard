import { forwardRef, useState, type HTMLAttributes, type ReactNode } from "react";
import "./avatar.css";

export type AvatarTamanho = "xs" | "sm" | "md" | "lg";
export type AvatarStatus = "online" | "away" | "offline";

export type AvatarProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** Nome completo: é dele que saem as iniciais e o nome acessível. */
  name: string;
  /** Iniciais prontas (a API já manda); sem elas, saem do `name`. */
  initials?: string;
  /** Gradiente que a API devolve hoje. É o fundo de fallback. */
  gradient?: string;
  /** Foto. Quando existe, manda; o gradiente cobre só o carregamento. */
  src?: string | null;
  /** 20 / 24 / 32 / 40. */
  size?: AvatarTamanho;
  /** Bolinha de presença. Entra no nome acessível, não só na cor. */
  status?: AvatarStatus;
};

const ROTULO_STATUS: Record<AvatarStatus, string> = {
  online: "online",
  away: "ausente",
  offline: "offline",
};

/** Iniciais a partir do nome: primeira e última palavra, no máximo duas letras. */
export function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "";
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] ?? "" : "";
  return (primeira + ultima).toUpperCase();
}

/**
 * Avatar do design aprovado: círculo com iniciais sobre gradiente, ou foto.
 *
 * O nome acessível existe nos dois modos — iniciais viram `role="img"` com o nome
 * completo, foto vira `alt` com o nome. Quando há `status`, ele entra no rótulo
 * ("Ana Ribeiro — online"): bolinha sozinha comunica presença só para quem vê cor.
 *
 * Erro de imagem cai para as iniciais em vez de deixar um quadrado quebrado.
 */
export const Avatar = forwardRef<HTMLSpanElement, AvatarProps>(function Avatar(
  { name, initials, gradient, src, size = "md", status, className, ...rest },
  ref,
) {
  const [falhou, setFalhou] = useState(false);
  const letras = initials ?? iniciaisDe(name);
  const mostrarImagem = Boolean(src) && !falhou;
  const rotulo = status ? `${name} — ${ROTULO_STATUS[status]}` : name;

  return (
    <span
      ref={ref}
      className={["mb-avatar", `mb-avatar--${size}`, status ? "mb-avatar--com-status" : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
      style={gradient ? { background: gradient } : undefined}
      {...rest}
    >
      {mostrarImagem ? (
        <img className="mb-avatar__foto" src={src ?? undefined} alt={rotulo} onError={() => setFalhou(true)} />
      ) : (
        <span className="mb-avatar__iniciais" role="img" aria-label={rotulo}>
          {letras}
        </span>
      )}
      {status ? <span className={`mb-avatar__status mb-avatar__status--${status}`} aria-hidden="true" /> : null}
    </span>
  );
});

export type AvatarGroupProps = {
  /** Nomes, na ordem. Acima de `max`, o resto vira "+N". */
  nomes: string[];
  max?: number;
  size?: AvatarTamanho;
  /** Iniciais prontas por nome, quando a API já manda. */
  iniciais?: Record<string, string>;
};

/**
 * Grupo de avatares com sobreposição de 8px e contador no fim.
 *
 * O "+N" é texto, não decoração: quem usa leitor de tela ouve quantos ficaram de
 * fora. O grupo inteiro leva o total no rótulo.
 */
export function AvatarGroup({ nomes, max = 3, size = "sm", iniciais }: AvatarGroupProps) {
  const visiveis = nomes.slice(0, max);
  const resto = nomes.length - visiveis.length;
  const descricao = resto > 0 ? `${nomes.length} pessoas, ${visiveis.length} mostradas` : `${nomes.length} pessoas`;

  return (
    <span className="mb-avatar-grupo" role="group" aria-label={descricao}>
      {visiveis.map((nome) => (
        <Avatar key={nome} name={nome} initials={iniciais?.[nome]} size={size} className="mb-avatar-grupo__item" />
      ))}
      {resto > 0 ? (
        <span className={`mb-avatar mb-avatar--${size} mb-avatar-grupo__resto`} aria-label={`mais ${resto}`}>
          {`+${resto}` as ReactNode}
        </span>
      ) : null}
    </span>
  );
}
