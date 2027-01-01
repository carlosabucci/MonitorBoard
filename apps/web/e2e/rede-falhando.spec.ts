import { expect, type Route, test } from "@playwright/test";

/**
 * Rede falhando (#169): a tela tem que dizer o que aconteceu e oferecer
 * "Tentar de novo", nunca ficar em branco.
 *
 * O app carrega normalmente e a falha entra depois, na navegação: as telas
 * buscam os dados ao serem visitadas, então é aí que a falha tem que aparecer.
 * Hoje só o Financeiro tem estado de erro com botão de repetir — as outras
 * telas são conferidas pelo invariante mais fraco que dá para exigir delas:
 * não ficam em branco e não derrubam o app. O Pulse é um caso à parte: o ciclo
 * de eNPS não vem de endpoint nenhum, então a tela mostra o conteúdo de
 * referência rotulado mesmo com a rota de kudos fora do ar.
 */
test.describe("rede falhando", () => {
  /**
   * As três rotas do Financeiro, juntas: a tela só se declara fora do ar quando
   * **nenhuma** das três responde (com uma de pé ela mostra o que veio). Derrubar
   * só a do overview deixou de reproduzir "servidor fora" quando os mocks do modo
   * de demonstração passaram a responder health e payroll.
   */
  const ROTAS_DO_FINANCEIRO = ["**/finances/overview*", "**/finances/health*", "**/finances/payroll*"];

  test("offline no Financeiro mostra o erro e o Tentar de novo recupera", async ({ page }) => {
    for (const rota of ROTAS_DO_FINANCEIRO) {
      await page.route(rota, (r) => r.abort("internetdisconnected"));
    }
    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });

    await navegacao.getByRole("button", { name: /^Financeiro/ }).click();

    // A mensagem é a mesma das outras telas: quem diz onde o usuário está é o
    // cabeçalho, que continua de pé no estado de erro.
    const erro = page.getByText(/Não foi possível carregar esta tela agora/);
    await expect(erro).toBeVisible({ timeout: 20_000 });
    const tentarDeNovo = page.getByRole("button", { name: "Tentar de novo" });
    await expect(tentarDeNovo).toBeVisible();

    // A regressão que este teste passa a cobrir: a tela inteira era trocada pelo
    // aviso, e sumiam o título, os filtros de período e a ação primária.
    await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Novo lançamento/ })).toBeVisible();

    for (const rota of ROTAS_DO_FINANCEIRO) {
      await page.unroute(rota);
    }
    await tentarDeNovo.click();
    await expect(erro).toBeHidden({ timeout: 20_000 });
  });

  test("erro no Feedback mantém o cabeçalho e a ação primária", async ({ page }) => {
    // Mesma família de rotas do painel: é a busca de fundo que alimenta a tela.
    for (const rota of ["**/stats*", "**/tasks*", "**/team*", "**/projects*", "**/okrs*", "**/announcements*", "**/notifications*", "**/messages*"]) {
      await page.route(rota, (r) => r.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' }));
    }
    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });
    await navegacao.getByRole("button", { name: /^Feedback/ }).click();

    await expect(page.getByRole("heading", { name: "Feedback" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: /Novo item/ })).toBeVisible();
    // O Painel continua montado em segundo plano e tem o próprio aviso (escondido),
    // então o texto resolve para mais de um elemento. O que interessa é o visível:
    // é o do Feedback, dentro da tela que acabou de abrir.
    await expect(
      page.getByText(/Não foi possível carregar esta tela agora/).filter({ visible: true }).first(),
    ).toBeVisible();
  });

  test("500 no Pulse não derruba a tela: o ciclo é de demonstração e ela diz isso", async ({ page }) => {
    await page.route("**/hr/pulse*", (rota) =>
      rota.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' }),
    );
    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });

    await navegacao.getByRole("button", { name: /^Pulse/ }).click();

    // A tela não depende de `/hr/pulse`: mostra o ciclo de referência, e o
    // rótulo é o que impede o número de exemplo de passar por dado da empresa.
    // O aviso aparece mais de uma vez (cabeçalho e nota do ciclo), então o
    // teste pega o primeiro em vez de exigir um só.
    // Preso ao subtítulo desta tela: o Painel fica montado em segundo plano e o
    // selo dele também diz "dados de demonstração", então procurar o texto solto
    // passaria sem provar nada sobre o Pulse.
    await expect(page.getByText(/respostas · dados de demonstração/)).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator("main")).not.toBeEmpty();
  });

  test("500 nas rotas do painel ao abrir mostra o aviso da casca e o Tentar de novo", async ({ page }) => {
    // As rotas de dado do painel caem; a sessão continua de pé, senão o app nem
    // chega na casca. É o caminho que antes engolia a falha em `.catch(() => [])`.
    for (const rota of ["**/stats*", "**/tasks*", "**/team*", "**/projects*", "**/okrs*", "**/announcements*", "**/notifications*", "**/messages*"]) {
      await page.route(rota, (r) => r.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' }));
    }
    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });

    const aviso = page.getByText(/Não foi possível carregar tudo agora/);
    await expect(aviso).toBeVisible({ timeout: 20_000 });
    // Com a API toda fora, a faixa da casca e a tela aberta têm, cada uma, o seu
    // "Tentar de novo": o da faixa é o primeiro no DOM e é o que repovoa tudo.
    const tentar = page.getByRole("button", { name: "Tentar de novo" }).first();
    await expect(tentar).toBeVisible();

    // Liberando as rotas, o botão repovoa as telas e o aviso some.
    for (const rota of ["**/stats*", "**/tasks*", "**/team*", "**/projects*", "**/okrs*", "**/announcements*", "**/notifications*", "**/messages*"]) {
      await page.unroute(rota);
    }
    await tentar.click();
    await expect(aviso).toBeHidden({ timeout: 20_000 });
  });

  /**
   * O mapa das 16 telas com a API fora do ar (#169).
   *
   * "Não ficar em branco" era invariante fraco demais: o cabeçalho sozinho já
   * não é vazio, então a tela podia perder o conteúdo inteiro e o teste passar.
   * Aqui cada tela de dado precisa dizer o que aconteceu.
   *
   * Ficam de fora, com motivo:
   * - **Pulse**: o ciclo de eNPS não vem de endpoint, então a tela mostra a
   *   referência rotulada mesmo com a rota de kudos fora (tem teste próprio);
   * - **Configurações**: não busca dado de tela — cada ação (salvar, sessões,
   *   idioma) avisa a própria falha, e é o que os testes dela prendem.
   */
  const TELAS_DE_DADO = [
    "Caixa de entrada",
    "Tarefas",
    "Notificações",
    "Calendário",
    "Equipe",
    "Projetos",
    "OKR",
    "Relatórios",
    "Comunicados",
    "Financeiro",
    "Contratação",
    "Gestão",
    "Feedback",
  ];

  test("com a API de dados em 500 desde a abertura, cada tela diz o que aconteceu", async ({ page }) => {
    // O 500 entra **antes** do `goto`: o app busca tudo na abertura, então armar
    // depois deixava as telas com o dado do carregamento inicial e não havia
    // falha nenhuma para mostrar — foi assim que este caso passou aqui e ficou
    // vermelho no CI.
    //
    // Sessão e o resumo da casca ficam de pé de propósito: sem eles o app nem
    // chega na navegação, e o que se quer provar é a tela de dado, não o login.
    await page.route("**/api/**", (rota) => {
      const url = rota.request().url();
      if (/\/auth\//.test(url) || /\/stats/.test(url)) return rota.continue();
      return rota.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' });
    });

    await page.goto("/");
    const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(navegacao).toBeVisible({ timeout: 30_000 });

    // A faixa da casca e o aviso da própria tela são as duas frases possíveis;
    // qual delas aparece depende de a tela ter busca própria ou herdar a do app.
    const aviso = page.getByText(/Não foi possível carregar (esta tela|tudo) agora/);

    for (const tela of TELAS_DE_DADO) {
      await navegacao.getByRole("button", { name: new RegExp(`^${tela}`) }).click();
      const principal = page.locator("main");
      await expect(principal).toBeVisible();
      await expect(principal).not.toBeEmpty();
      await expect(aviso.first(), `${tela} com a API em 500`).toBeVisible({ timeout: 20_000 });
    }
  });
});

test("resposta lenta mostra esqueleto, não erro", async ({ page }) => {
  // 5 s de espera: abaixo do prazo de 10 s do cliente, então é carregando.
  await page.route("**/finances/overview*", async (rota) => {
    await new Promise((ok) => setTimeout(ok, 5_000));
    await rota.continue();
  });
  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });
  await navegacao.getByRole("button", { name: /^Financeiro/ }).click();

  // O esqueleto do kit é um role="status" com aria-busy. O seletor fica preso ao
  // painel do Financeiro: `[aria-busy]` solto casa com qualquer esqueleto da
  // página e passaria mesmo com a tela em branco.
  const painel = page.locator("main");
  const esqueleto = painel.locator('[aria-busy="true"]');
  await expect(esqueleto).toBeVisible({ timeout: 5_000 });
  await expect(painel.getByText(/Não foi possível carregar esta tela agora/)).toHaveCount(0);

  // Depois dos 5 s a resposta chega: o esqueleto sai e o erro continua ausente.
  await expect(esqueleto).toBeHidden({ timeout: 15_000 });
  await expect(painel.getByText(/Não foi possível carregar esta tela agora/)).toHaveCount(0);
});

test("busca de fundo que falha aparece no aviso e o Tentar de novo recupera", async ({ page }) => {
  // Calendário e caixa de entrada buscam em segundo plano depois do login. Antes
  // a falha era engolida e a tela ficava sem os dados sem dizer nada (#169).
  let falhar = true;
  const responder = (rota: Route) =>
    falhar
      ? rota.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' })
      : rota.continue();

  await page.route("**/calendar/events*", responder);
  await page.route("**/messages/inbox*", responder);

  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });

  const aviso = page.getByRole("status").filter({ hasText: /Não foi possível carregar tudo agora/ });
  await expect(aviso).toBeVisible({ timeout: 20_000 });

  falhar = false;
  // O app pode ter uma busca da primeira rodada ainda em voo quando o botão é
  // clicado (servidor frio, módulos compilando). Cada clique começa uma rodada
  // nova e ignora o resultado das anteriores, então insistir é o comportamento
  // certo aqui: o que se exige é que o aviso suma, não que suma no primeiro clique.
  await aviso.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(aviso).toBeHidden({ timeout: 20_000 });
});

/**
 * O mesmo aviso não pode aparecer duas vezes em tela nenhuma.
 *
 * A casca e a página desenham a **mesma frase** (`comum.apiIndisponivel`)
 * quando uma busca de fundo falha. Na Visão geral a #1233 fez a página calar
 * quando a casca está falando; a Caixa de entrada ficou de fora e o teste não
 * cobria — dois `role="status"` com o mesmo texto quebram o strict mode do
 * Playwright e, no leitor de tela, a frase é anunciada duas vezes.
 */
test("o aviso de falha de fundo é um só em cada tela", async ({ page }) => {
  const responder = (rota: Route) =>
    rota.fulfill({ status: 500, contentType: "application/json", body: '{"message":"erro"}' });

  await page.route("**/messages/inbox*", responder);
  await page.route("**/calendar/events*", responder);

  await page.goto("/");
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navegacao).toBeVisible({ timeout: 30_000 });

  const aviso = page.getByRole("status").filter({ hasText: /Não foi possível carregar tudo agora/ });
  await expect(aviso).toHaveCount(1, { timeout: 20_000 });

  // A Caixa de entrada é a tela que recebia a falha da própria busca e repetia
  // o recado: aqui é onde o segundo aviso aparecia.
  await navegacao.getByRole("button", { name: /^Caixa de entrada/ }).click();
  await expect(page.locator(".page.active h1")).toHaveText("Caixa de entrada", { timeout: 20_000 });
  await expect(aviso).toHaveCount(1, { timeout: 20_000 });

  // E continua um só nas outras telas que leem a mesma falha de fundo.
  await navegacao.getByRole("button", { name: /^Visão geral/ }).click();
  await expect(page.locator(".page.active h1")).toHaveText("Visão geral", { timeout: 20_000 });
  await expect(aviso).toHaveCount(1, { timeout: 20_000 });
});
