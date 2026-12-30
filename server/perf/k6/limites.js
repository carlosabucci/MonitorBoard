/**
 * Os limites que transformam o k6 em gate (#832).
 *
 * O número não é escolhido aqui: `docs/requisitos.json` é a fonte da meta da API
 * (p95 de 250 ms nas rotas quentes e erro abaixo de 1%), e o `bench` já reprova
 * quando o documento e o medido divergem. O p99 entra como guarda de cauda, sem
 * meta declarada — é o que pega o caso em que a média está boa e alguém espera
 * dois segundos.
 *
 * O k6 sai com código 1 quando um limite estoura, então o cenário serve de gate
 * em pipeline sem nenhum passo extra.
 */
export const P95_MS = 250;
export const P99_MS = 1000;

export const LIMITES = {
  // Meta de `docs/requisitos.json` (chave `api-erro`).
  http_req_failed: ["rate<0.01"],

  // Rotas quentes: as quatro que a tela abre junto e o login do começo da sessão.
  "http_req_duration{rota:tarefas}": [`p(95)<${P95_MS}`, `p(99)<${P99_MS}`],
  "http_req_duration{rota:projetos}": [`p(95)<${P95_MS}`, `p(99)<${P99_MS}`],
  "http_req_duration{rota:relatorios}": [`p(95)<${P95_MS}`, `p(99)<${P99_MS}`],
  "http_req_duration{rota:saude}": ["p(95)<100"],

  // Toda requisição marcada com `rota` tem teto; o que não é marcado não entra
  // na conta, para uma chamada nova não derrubar o cenário sem ninguém saber.
  checks: ["rate>0.99"],
};
