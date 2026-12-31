import { describe, expect, it } from "vitest";
import { dicionarioCompleto, type ChaveTexto } from "@monitorboard/i18n";

/**
 * Concordância de gênero no espanhol (#179).
 *
 * O espanhol exige concordância que o português não cobra do mesmo jeito:
 * "nueva tarea" e "nuevo proyecto" mudam o adjetivo com o substantivo, e
 * "contraseña" é feminino mesmo sendo "senha" no pt e "password" no en. Tradução
 * feita com pressa erra justamente aí, e o erro não quebra build: aparece na
 * tela como "Nuevo tarea".
 *
 * A lista é curada de propósito. Uma regra automática de gênero em espanhol
 * precisa de dicionário de substantivos e de exceções (el agua, el día), e o
 * projeto não tem dicionário de espanhol. O que dá para fazer é fixar as chaves
 * em que artigo ou adjetivo aparecem antes do substantivo — as que erram — e
 * conferir o pedaço que carrega a concordância, não a frase inteira: reescrever
 * o resto do texto não deve reprovar aqui.
 */
const DICIONARIO = await dicionarioCompleto();

const CONCORDANCIA: { chave: ChaveTexto; esperado: RegExp; motivo: string }[] = [
  { chave: "tarefas.nova", esperado: /^Nueva tarea$/, motivo: "tarea é feminino" },
  { chave: "tarefas.vazio", esperado: /^Ninguna tarea\b/, motivo: "tarea é feminino" },
  { chave: "projetos.novo", esperado: /^Nuevo proyecto$/, motivo: "proyecto é masculino" },
  { chave: "projetos.vazio", esperado: /^Ningún proyecto\b/, motivo: "proyecto é masculino" },
  { chave: "projetos.vazioTelaDescricao", esperado: /^Crea el primer proyecto\b/, motivo: "proyecto é masculino" },
  { chave: "preferencias.senha.nova", esperado: /^Contraseña nueva$/, motivo: "contraseña é feminino, adjetivo depois" },
  { chave: "preferencias.senha.confirmar", esperado: /^Confirmar contraseña nueva$/, motivo: "contraseña é feminino" },
  { chave: "preferencias.senha.descricao", esperado: /^La contraseña nueva\b/, motivo: "contraseña é feminino" },
  { chave: "preferencias.excluirConta.descricao", esperado: /^Esto elimina tu cuenta\b/, motivo: "cuenta é feminino" },
  { chave: "equipe.convite.titulo", esperado: /^Invitar a una persona$/, motivo: "persona é feminino" },
  { chave: "entrada.senha.titulo", esperado: /^Define tu contraseña$/, motivo: "contraseña é feminino" },
  { chave: "entrada.revisao.selo", esperado: /^Inserth · Cuenta nueva$/, motivo: "cuenta é feminino" },
  { chave: "entrada.doisFatores.titulo", esperado: /^Verificación en dos pasos$/, motivo: "verificación é feminino" },
  { chave: "preferencias.doisFatores.ativada", esperado: /^Verificación en dos pasos activada\.$/, motivo: "verificación é feminino" },
];

describe("espanhol", () => {
  it("mantém a concordância de gênero nas chaves com artigo ou adjetivo", () => {
    const erradas = CONCORDANCIA.filter(({ chave, esperado }) => !esperado.test(DICIONARIO[chave].es)).map(
      ({ chave, esperado, motivo }) =>
        `${chave}: ${JSON.stringify(DICIONARIO[chave].es)} não casa com ${esperado} (${motivo})`,
    );

    expect(erradas).toEqual([]);
  });
});
