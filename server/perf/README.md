# Carga (#832)

Harness de carga da API com [k6](https://k6.io). Mede as rotas quentes sob uso
realista e reprova quando estoura o limite — o mesmo número que está em
`docs/requisitos.json` (p95 de 250 ms e erro abaixo de 1%).

Não roda em PR: carga é medida antes de release e sob demanda. O que roda em PR
é o `requisitos.yml` (tamanho do bundle), não isto.

## Instalar o k6

É binário único, não dependência npm — e não entra no `package.json` para não
sugerir que o repositório precisa dele para buildar.

```bash
# Linux (Debian/Ubuntu)
sudo gpg -k && sudo apt-get install -y gnupg ca-certificates
# ou o binário direto:
curl -sSL https://github.com/grafana/k6/releases/latest/download/k6-v1.3.0-linux-amd64.tar.gz \
  | tar -xz --strip-components=1 -C /usr/local/bin k6-v1.3.0-linux-amd64/k6
k6 version
```

## Preparar o ambiente

```bash
npm run ambiente                      # banco, cache, migração, seed e API no ar
npm --prefix server/nest-api run prisma:seed   # usuários e projetos de demonstração
npm run perf:seed                     # 10 mil tarefas, 5 mil lançamentos, um ano de atividade
```

**O limite por IP precisa subir antes de medir.** A API limita 100 requisições por
minuto por cliente (`THROTTLE_LIMIT`), e o login, 10 por 15 minutos. Com o padrão,
100 usuários virtuais recebem 429 e o relatório mede o limitador, não a API:

```bash
THROTTLE_LIMIT=100000 THROTTLE_TTL=1000 npm --prefix server/nest-api run start:dev
```

O cenário confere isso no `setup()`: cinco requisições seguidas em
`/health/live`; se alguma voltar 429, ele para antes de medir.

## Cenários

| Cenário  | Comando                 | Para quê                                                        |
| -------- | ----------------------- | --------------------------------------------------------------- |
| Fumaça   | `npm run perf:fumaca`   | A API responde e o formato é o esperado. Rode primeiro.         |
| Carga    | `npm run perf:carga`    | Rampa até 100 usuários, 3 min no topo. É o número do relatório. |
| Estresse | `npm run perf:estresse` | Sobe até quebrar, para achar o teto.                            |
| Relatório | `npm run perf:relatorios` | 100 VUs em `GET /reports` por 5 min, com `/tasks` em paralelo (#167). |

O login acontece **uma vez**, no `setup()`, e o token é reaproveitado por todas
as VUs — `POST /auth/login` tem limite de 10 tentativas por 15 minutos e não faz
sentido como rota de carga.

## O relatório de `/reports` (#167)

O cenário `relatorios.js` é o único que tem relatório versionado, porque é o
único cujo número a issue pede guardado:

```bash
k6 run --summary-export /tmp/k6.json --out csv=/tmp/k6.csv server/perf/k6/relatorios.js
npm run perf:relatorio -- /tmp/k6.json --csv /tmp/k6.csv
```

Isso escreve `docs/bench/reports-<data>.md` com p95/p99/erro por rota, o p95 de
`/reports` minuto a minuto e o comando para reproduzir. Sem os arquivos de
entrada, o mesmo script escreve o relatório com os números marcados como
**pendente** — é o estado de hoje, e é de propósito: número estimado em
relatório de carga engana quem lê depois.

O cenário recusa host que não seja local; `PERF_PERMITIR_REMOTO=1` existe só para
ambiente descartável e autorizado. **Produção não é alvo, em nenhuma hipótese.**

## Dataset

`npm run perf:seed` cria 10 mil tarefas, 5 mil lançamentos e 5 mil atividades,
com semente fixa: a mesma semente dá o mesmo dataset, então dois relatórios são
comparáveis. Tudo nasce com o prefixo `perf-`, e `npm run perf:limpar` apaga
**só** isso — o seed de demonstração fica intacto.

```bash
npm run perf:seed -- --tarefas 1000 --meses 6   # volume menor, para ensaio
npm run perf:limpar
```

## Limites

`k6/limites.js` é a única lista. O p95 de 250 ms e o erro de 1% vêm de
`docs/requisitos.json`; o p99 de 1000 ms é guarda de cauda, sem meta declarada.
O k6 sai com código 1 quando um limite estoura, então o cenário serve de gate em
qualquer pipeline.

## Relatório

Depois de rodar carga e estresse, o resultado vira `docs/bench/carga-<data>.md`:
data, commit, máquina, volume do dataset, p95 e p99 por rota, taxa de erro, RPS
e o teto encontrado no estresse. Medição sem data e sem comando não vale — a
mesma regra de `docs/requisitos.md`.

## Limpeza

```bash
npm run perf:limpar                  # apaga o dataset de carga
docker compose -f server/compose.yml down    # derruba o ambiente (mantém os volumes)
```
