/**
 * Os passos do cadastro na tela de entrada (#790).
 *
 * O wizard tem quatro etapas e cada uma pode falhar de um jeito diferente: senha
 * curta e senhas diferentes paravam no servidor em vez de na tela, o código de
 * seis dígitos não conferia antes de chamar a API, o reenvio deixava os dígitos
 * velhos no campo, e a revisão final podia ficar travada quando o login
 * automático dava errado. Aqui cada um desses fica preso.
 *
 * O passo de login e o preloader têm teste próprio (`AuthScreen.login.test.tsx`
 * e `AuthScreen.preloader.test.tsx`); este arquivo começa onde eles terminam.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";

const cadastrar = vi.fn();
const verificarCadastro = vi.fn();
const login = vi.fn();
const verificar2FA = vi.fn();
const buscadores = {
  fetchCurrentUser: vi.fn(),
  fetchStats: vi.fn(),
  fetchMessages: vi.fn(),
  fetchTasks: vi.fn(),
  fetchNotifications: vi.fn(),
  fetchTeam: vi.fn(),
  fetchActivity: vi.fn(),
  fetchProjects: vi.fn(),
  fetchOKRs: vi.fn(),
  fetchAnnouncements: vi.fn(),
};

vi.mock("./api", async (importOriginal) => {
  const real = await importOriginal<typeof import("./api")>();
  return {
    ...real,
    authApi: {
      ...real.authApi,
      register: (...args: unknown[]) => cadastrar(...args),
      verifyRegister: (...args: unknown[]) => verificarCadastro(...args),
      login: (...args: unknown[]) => login(...args),
      verify2FA: (...args: unknown[]) => verificar2FA(...args),
    },
    fetchCurrentUser: () => buscadores.fetchCurrentUser(),
    fetchStats: () => buscadores.fetchStats(),
    fetchMessages: () => buscadores.fetchMessages(),
    fetchTasks: () => buscadores.fetchTasks(),
    fetchNotifications: () => buscadores.fetchNotifications(),
    fetchTeam: () => buscadores.fetchTeam(),
    fetchActivity: () => buscadores.fetchActivity(),
    fetchProjects: () => buscadores.fetchProjects(),
    fetchOKRs: () => buscadores.fetchOKRs(),
    fetchAnnouncements: () => buscadores.fetchAnnouncements(),
  };
});

const { AuthScreen } = await import("./AuthScreen");
const { ApiError } = await import("./api");

function montar() {
  const pronto = vi.fn();
  const { container } = render(
    <AuthScreen onLogin={pronto} dark={false} onToggleDark={() => undefined} />,
  );
  return { pronto, container };
}

async function abrirCadastro() {
  await userEvent.click(screen.getByRole("button", { name: texto("entrada.login.criarConta") }));
}

/** Etapa 1: nome, e-mail corporativo e o código da empresa (4 letras, 4 dígitos). */
async function preencherDados() {
  await userEvent.type(screen.getByLabelText(texto("entrada.campo.nome")), "Ana Ribeiro");
  await userEvent.type(
    screen.getByLabelText(texto("entrada.campo.emailCorporativo")),
    "ana@inserth.com",
  );
  for (const [i, letra] of [..."IVNO"].entries()) {
    await userEvent.type(
      screen.getByLabelText(texto("entrada.campo.codigoLetra", undefined, { n: i + 1 })),
      letra,
    );
  }
  for (const [i, digito] of [..."2009"].entries()) {
    await userEvent.type(
      screen.getByLabelText(texto("entrada.campo.codigoNumero", undefined, { n: i + 1 })),
      digito,
    );
  }
}

async function continuar() {
  await userEvent.click(screen.getByRole("button", { name: texto("entrada.continuar") }));
}

/** Leva o wizard até a etapa de senha, com a etapa 1 já preenchida e aceita. */
async function irAteASenha() {
  cadastrar.mockClear();
  await abrirCadastro();
  await preencherDados();
  await continuar();
  expect(await screen.findByText(texto("entrada.senha.titulo"))).toBeInTheDocument();
}

async function preencherSenha(senha: string, confirmacao = senha) {
  await userEvent.type(screen.getByLabelText(texto("entrada.campo.senha")), senha);
  await userEvent.type(screen.getByLabelText(texto("entrada.campo.confirmarSenha")), confirmacao);
}

async function preencherCodigo(digitos: string) {
  const caixas = document.querySelectorAll<HTMLInputElement>("input.auth-otp-digit");
  for (const [i, digito] of [...digitos].entries()) {
    await userEvent.type(caixas[i], digito);
  }
}

beforeEach(() => {
  for (const fn of [cadastrar, verificarCadastro, login, verificar2FA]) fn.mockReset();
  for (const fn of Object.values(buscadores)) fn.mockReset();
  cadastrar.mockResolvedValue({ message: "ok", pendingToken: "pending-1" });
});

describe("cadastro — etapa da senha", () => {
  it("senha curta para na tela e marca o campo, sem chamar a API", async () => {
    montar();
    await irAteASenha();
    await preencherSenha("curta");
    await continuar();

    expect(await screen.findByText(texto("entrada.erro.senhaCurta"))).toBeInTheDocument();
    expect(screen.getByLabelText(texto("entrada.campo.senha"))).toHaveAttribute("aria-invalid", "true");
    expect(cadastrar).not.toHaveBeenCalled();
  });

  it("senhas diferentes param na tela e apontam a confirmação, não a senha", async () => {
    montar();
    await irAteASenha();
    await preencherSenha("segredo-123", "segredo-124");
    await continuar();

    expect(await screen.findByText(texto("entrada.erro.senhasDiferentes"))).toBeInTheDocument();
    expect(screen.getByLabelText(texto("entrada.campo.confirmarSenha"))).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText(texto("entrada.campo.senha"))).not.toHaveAttribute("aria-invalid");
    expect(cadastrar).not.toHaveBeenCalled();
  });

  it("manda nome, e-mail em minúsculas e o código no formato LLLL-DDDD", async () => {
    montar();
    await irAteASenha();
    await preencherSenha("segredo-123");
    await continuar();

    await waitFor(() => expect(cadastrar).toHaveBeenCalledTimes(1));
    expect(cadastrar.mock.calls[0][0]).toMatchObject({
      name: "Ana Ribeiro",
      email: "ana@inserth.com",
      password: "segredo-123",
      inviteCode: "IVNO-2009",
    });
  });

  it("cadastro aceito leva para o código de seis dígitos", async () => {
    montar();
    await irAteASenha();
    await preencherSenha("segredo-123");
    await continuar();

    expect(await screen.findByText(texto("entrada.email.titulo"))).toBeInTheDocument();
  });

  it("cadastro recusado mostra a mensagem da API, não erro genérico", async () => {
    cadastrar.mockRejectedValue(
      new ApiError(409, "Este e-mail já tem conta.", undefined, "http"),
    );
    montar();
    await irAteASenha();
    await preencherSenha("segredo-123");
    await continuar();

    expect(await screen.findByText("Este e-mail já tem conta.")).toBeInTheDocument();
    expect(screen.queryByText(texto("entrada.email.titulo"))).not.toBeInTheDocument();
  });
});

describe("cadastro — código do e-mail", () => {
  async function irAteOCodigo() {
    montar();
    await irAteASenha();
    await preencherSenha("segredo-123");
    await continuar();
    expect(await screen.findByText(texto("entrada.email.titulo"))).toBeInTheDocument();
  }

  it("código incompleto não chama a verificação e avisa", async () => {
    await irAteOCodigo();
    await preencherCodigo("123");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.email.confirmar") }),
    );

    expect(await screen.findByText(texto("entrada.doisFatores.erroCodigo"))).toBeInTheDocument();
    expect(verificarCadastro).not.toHaveBeenCalled();
  });

  it("código completo confere com o token pendente e leva para a revisão", async () => {
    verificarCadastro.mockResolvedValue({ message: "ok" });
    await irAteOCodigo();
    await preencherCodigo("123456");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.email.confirmar") }),
    );

    await waitFor(() => expect(verificarCadastro).toHaveBeenCalledTimes(1));
    expect(verificarCadastro.mock.calls[0][0]).toMatchObject({
      pendingToken: "pending-1",
      code: "123456",
    });
    expect(await screen.findByText(texto("entrada.revisao.titulo"))).toBeInTheDocument();
  });

  it("código recusado mostra a mensagem da API e fica na etapa", async () => {
    verificarCadastro.mockRejectedValue(
      new ApiError(400, "Código expirado.", undefined, "http"),
    );
    await irAteOCodigo();
    await preencherCodigo("123456");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.email.confirmar") }),
    );

    expect(await screen.findByText("Código expirado.")).toBeInTheDocument();
    expect(screen.queryByText(texto("entrada.revisao.titulo"))).not.toBeInTheDocument();
  });

  it("reenviar limpa as caixas e pede um código novo", async () => {
    await irAteOCodigo();
    await preencherCodigo("123456");
    cadastrar.mockClear();

    await userEvent.click(screen.getByText(texto("entrada.email.reenviar")));

    await waitFor(() => expect(cadastrar).toHaveBeenCalledTimes(1));
    const caixas = document.querySelectorAll<HTMLInputElement>("input.auth-otp-digit");
    for (const caixa of caixas) expect(caixa).toHaveValue("");
  });

  it("reenvio que falha avisa em vez de fingir que reenviou", async () => {
    await irAteOCodigo();
    cadastrar.mockRejectedValue(new ApiError(429, "Muitos pedidos.", undefined, "http"));

    await userEvent.click(screen.getByText(texto("entrada.email.reenviar")));

    expect(await screen.findByText(texto("entrada.doisFatores.erroReenviar"))).toBeInTheDocument();
  });
});

describe("cadastro — revisão final", () => {
  async function irAteARevisao() {
    verificarCadastro.mockResolvedValue({ message: "ok" });
    montar();
    await irAteASenha();
    await preencherSenha("segredo-123");
    await continuar();
    expect(await screen.findByText(texto("entrada.email.titulo"))).toBeInTheDocument();
    await preencherCodigo("123456");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.email.confirmar") }),
    );
    expect(await screen.findByText(texto("entrada.revisao.titulo"))).toBeInTheDocument();
  }

  it("mostra o que foi preenchido antes de deixar entrar", async () => {
    await irAteARevisao();

    expect(screen.getByText("Ana Ribeiro")).toBeInTheDocument();
    expect(screen.getByText("ana@inserth.com")).toBeInTheDocument();
    expect(screen.getByText("IVNO-2009")).toBeInTheDocument();
  });

  it("criar e acessar faz o login com a mesma senha do cadastro", async () => {
    login.mockResolvedValue({ accessToken: "a-1", refreshToken: "r-1", user: { id: "u-1" } });
    for (const fn of Object.values(buscadores)) fn.mockResolvedValue([]);
    await irAteARevisao();

    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.revisao.criarEAcessar") }),
    );

    await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
    expect(login.mock.calls[0][0]).toMatchObject({
      email: "ana@inserth.com",
      password: "segredo-123",
    });
  });

  it("quando o login automático falha, a conta criada segue para dentro", async () => {
    login.mockRejectedValue(new ApiError(403, "Conta aguardando aprovação.", undefined, "http"));
    await irAteARevisao();

    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.revisao.criarEAcessar") }),
    );

    expect(await screen.findByText(texto("entrada.sucesso.preparando"))).toBeInTheDocument();
  });

  it("editar volta para a etapa da senha sem perder o que já foi preenchido", async () => {
    await irAteARevisao();

    await userEvent.click(screen.getByRole("button", { name: texto("entrada.revisao.editar") }));

    expect(await screen.findByText(texto("entrada.senha.titulo"))).toBeInTheDocument();
    expect(screen.getByLabelText(texto("entrada.campo.senha"))).toHaveValue("segredo-123");
  });
});

describe("login — segundo fator", () => {
  async function irAteO2FA() {
    login.mockResolvedValue({ requires2FA: true, tempToken: "temp-1" });
    montar();
    await userEvent.type(
      screen.getByLabelText(texto("entrada.campo.email")),
      "ana@inserth.com",
    );
    await userEvent.type(screen.getByLabelText(texto("entrada.campo.senha")), "segredo-123");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.login.entrar") }),
    );
    expect(await screen.findByText(texto("entrada.doisFatores.titulo"))).toBeInTheDocument();
  }

  it("código incompleto não chama a verificação", async () => {
    await irAteO2FA();
    await preencherCodigo("12");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.doisFatores.verificar") }),
    );

    expect(await screen.findByText(texto("entrada.doisFatores.erroCodigo"))).toBeInTheDocument();
    expect(verificar2FA).not.toHaveBeenCalled();
  });

  it("código certo entra com o token temporário do login parcial", async () => {
    verificar2FA.mockResolvedValue({ accessToken: "a-2", refreshToken: "r-2", user: { id: "u-1" } });
    for (const fn of Object.values(buscadores)) fn.mockResolvedValue([]);
    await irAteO2FA();
    await preencherCodigo("654321");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.doisFatores.verificar") }),
    );

    await waitFor(() => expect(verificar2FA).toHaveBeenCalledTimes(1));
    expect(verificar2FA.mock.calls[0]).toEqual([{ token: "654321" }, "temp-1"]);
    expect(await screen.findByText(texto("entrada.sucesso.preparando"))).toBeInTheDocument();
  });

  it("código recusado mostra a mensagem da API e fica na etapa", async () => {
    verificar2FA.mockRejectedValue(new ApiError(400, "Código inválido.", undefined, "http"));
    await irAteO2FA();
    await preencherCodigo("000000");
    await userEvent.click(
      screen.getByRole("button", { name: texto("entrada.doisFatores.verificar") }),
    );

    expect(await screen.findByText("Código inválido.")).toBeInTheDocument();
    expect(screen.queryByText(texto("entrada.sucesso.preparando"))).not.toBeInTheDocument();
  });
});
