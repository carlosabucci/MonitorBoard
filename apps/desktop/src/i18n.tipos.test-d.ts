/**
 * Teste de tipo (roda no `tsc` do build, não no vitest): cada `@ts-expect-error`
 * abaixo só passa se a linha seguinte realmente falhar. Se a tipagem afrouxar,
 * o build quebra por diretiva não usada.
 */
import { texto } from "@monitorboard/i18n";

// Caminho feliz: chave de texto fixo, sem variáveis.
texto("tarefas.titulo");
texto("tarefas.titulo", "en");

// Caminho feliz: chave com placeholder recebe exatamente as variáveis do texto.
texto("tarefas.resumo", "pt", { abertas: 1, concluidas: 0 });

// @ts-expect-error chave que não existe
texto("tarefas.titul");

// @ts-expect-error chave com placeholder exige as variáveis
texto("tarefas.resumo", "pt");

// @ts-expect-error variável com nome errado
texto("tarefas.resumo", "pt", { abertas: 1, concluida: 0 });

// @ts-expect-error chave de texto fixo não aceita variável
texto("tarefas.titulo", "pt", { abertas: 1 });

// @ts-expect-error idioma fora da lista
texto("tarefas.titulo", "fr");
