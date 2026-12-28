# @monitorboard/mocks

Dados de demonstração e handlers de [MSW](https://mswjs.io) da API do MonitorBoard.

## Para que serve

Desenvolver e revisar tela sem depender da API: o app sobe com dados de verdade
(nomes, cargos e números do mockup aprovado) em vez de tela vazia ou "Lorem ipsum".

## Como usar

```bash
# no app, com os mocks no lugar da API
npm run dev:mock          # equivale a VITE_MOCKS=1 vite

# dev normal: fala com a API de verdade pelo proxy do Vite
npm run dev
```

O worker do MSW sobe antes do primeiro render, dentro de `src/main.tsx`. Fora do
`VITE_MOCKS=1` nada muda no comportamento do app.

## O que já está mockado

Auth (`login`, `refresh`, `logout`, `me`, `sessions`, senha), `stats`, `activity`,
tarefas (lista, stats, criar, editar, apagar — com estado em memória), projetos,
OKR, equipe, caixa de entrada e notificações, agenda, financeiro, convites e pulse.

Rota que não está na lista responde **404 no envelope da API**, com o caminho na
mensagem: uma tela nova aparece quebrada no dev em vez de pendurar num fetch que
nunca volta.

## Formato

Toda resposta usa o envelope real da API (`{ success, timestamp, data }`), o mesmo
que `api.ts` desembrulha. Isso está em `src/envelope.ts` e tem teste.

## Nos testes

```ts
import { server } from "@monitorboard/mocks/server";
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

`apps/desktop/src/api.mocks.test.ts` usa isso para provar que a camada de API do
app puxa do pacote.
