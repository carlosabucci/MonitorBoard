import { describe, expect, it } from "vitest";
import { textoPlural } from "./lib/i18n-plural";
import { CHAVE_POR_ERRO, mensagemDeErro } from "./i18n-errors";
import { IDIOMAS, carregarIdioma } from "@monitorboard/i18n";

// Inglês e espanhol são carregados sob demanda (#1035): o teste pede antes.
await carregarIdioma("en");
await carregarIdioma("es");

describe("textoPlural", () => {
  it("escolhe a forma por número nos três idiomas", () => {
    expect(textoPlural("contagem.tarefasAbertas", "pt", 0)).toBe("nenhuma tarefa aberta");
    expect(textoPlural("contagem.tarefasAbertas", "pt", 1)).toBe("1 tarefa aberta");
    expect(textoPlural("contagem.tarefasAbertas", "pt", 2)).toBe("2 tarefas abertas");

    expect(textoPlural("contagem.tarefasAbertas", "en", 1)).toBe("1 open task");
    expect(textoPlural("contagem.tarefasAbertas", "en", 2)).toBe("2 open tasks");

    expect(textoPlural("contagem.tarefasAbertas", "es", 1)).toBe("1 tarea abierta");
    expect(textoPlural("contagem.tarefasAbertas", "es", 3)).toBe("3 tareas abiertas");
  });

  it("zero tem forma própria nos três idiomas", () => {
    // O CLDR manda o 0 para a forma `one` em pt e es, o que produziria
    // "0 tarefa aberta". A forma `zero` existe para o texto não ficar estranho.
    expect(textoPlural("contagem.pessoasOnline", "pt", 0)).toBe("ninguém online");
    expect(textoPlural("contagem.pessoasOnline", "en", 0)).toBe("nobody online");
    expect(textoPlural("contagem.pessoasOnline", "es", 0)).toBe("nadie en línea");
    for (const { valor } of IDIOMAS) {
      expect(textoPlural("contagem.pessoasOnline", valor, 0)).not.toBe(textoPlural("contagem.pessoasOnline", valor, 1));
    }
  });

  it("não perde a concordância do adjetivo", () => {
    expect(textoPlural("contagem.tarefasAtrasadas", "pt", 1)).toBe("1 tarefa atrasada");
    expect(textoPlural("contagem.tarefasAtrasadas", "es", 1)).toBe("1 tarea atrasada");
  });
});

describe("mensagemDeErro", () => {
  it("traduz as mensagens do contrato nos três idiomas", () => {
    const msg = "Email ou senha incorretos";
    expect(mensagemDeErro(msg, "pt")).toBe("Email ou senha incorretos");
    expect(mensagemDeErro(msg, "en")).toBe("Wrong email or password");
    expect(mensagemDeErro(msg, "es")).toBe("Correo o contraseña incorrectos");
  });

  it("ignora espaço nas pontas", () => {
    expect(mensagemDeErro("  Email já cadastrado  ", "en")).toBe("This email is already registered");
  });

  it("mensagem desconhecida cai no texto da API, não em erro genérico", () => {
    expect(mensagemDeErro("Alguma coisa nova da API", "en")).toBe("Alguma coisa nova da API");
  });

  it("toda mensagem do mapa devolve texto nos três idiomas", () => {
    for (const mensagem of Object.keys(CHAVE_POR_ERRO)) {
      for (const { valor } of IDIOMAS) {
        expect(mensagemDeErro(mensagem, valor).length, `${mensagem} em ${valor}`).toBeGreaterThan(0);
      }
    }
  });

  it("as mensagens de login e cadastro do contrato têm tradução", () => {
    // Lista do §2.1 da #20 para os fluxos que o usuário vê antes de entrar.
    const contrato = [
      "Email ou senha incorretos",
      "Email já cadastrado",
      "Código de convite inválido",
      "Código de verificação incorreto.",
      "Conta bloqueada por excesso de tentativas. Tente novamente em 15 minutos.",
      "Seu cargo ainda não foi atribuído. Aguarde aprovação de um administrador.",
    ];
    for (const mensagem of contrato) {
      expect(CHAVE_POR_ERRO[mensagem], `sem chave: ${mensagem}`).toBeDefined();
    }
  });
});
