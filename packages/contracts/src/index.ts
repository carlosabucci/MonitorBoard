/**
 * Contratos da API, compartilhados entre app e backend.
 *
 * Regra: nenhum tipo de resposta de API é redefinido dentro do app. Se o campo
 * muda aqui, o app para de compilar — é o que evita a tela quebrar em silêncio
 * quando o backend muda.
 */

export type ApiError = {
  code: string;
  message: string;
  details?: Record<string, string>;
};

export type HealthResponse = {
  status: "ok" | "degraded";
  version: string;
  commit: string;
  uptimeSeconds: number;
};

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
