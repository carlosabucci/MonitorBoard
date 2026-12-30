# ADR 0015 — Kubernetes como vitrine, não alvo de deploy

- **Status**: proposto
- **Data**: 30/12/2026
- **Issues**: #843

## Contexto

O projeto roda em Compose local e o deploy é o Render — um serviço só, sem cluster. Não existe
problema de hoje que Kubernetes resolva: não há tráfego, não há múltiplas regiões e não há time de
operação. Ao mesmo tempo, o repositório é público e serve de vitrine de engenharia; manifesto de
Kubernetes é uma das coisas que se olha.

O risco de ter manifesto é o de sempre: alguém achar que produção depende dele e passar a tratá-lo
como se estivesse no ar.

## Decisão

`server/k8s/` com kustomize: uma **base** (Deployment, Service, ConfigMap, Secret como modelo, HPA e
PDB) e duas sobreposições — `local`, que roda num cluster kind na máquina de quem desenvolve, e
`producao`, que é **modelo** (três réplicas, Ingress, imagem de registry) e não é aplicada em lugar
nenhum.

O cluster local é criado por `npm run k8s:local` (kind em cima do Docker que o projeto já exige) e
derrubado por `--limpar`. Nada de cluster na nuvem, nada de serviço pago, nada de deploy.

As sondas usam as rotas que existem (`/api/v1/health/live` e `/api/v1/health/ready`), e os limites de
memória saem da meta de `docs/requisitos.json`.

## Alternativas consideradas

- **Não ter manifesto**: é a opção mais honesta de curto prazo, mas o pedido era ter a vitrine e o
  desenho de operação escrito. Sem manifesto, a decisão de como rodar em cluster fica só na cabeça.
- **Deploy real em cluster gerenciado**: custo mensal que o projeto decidiu não ter agora, e um alvo
  de deploy a manter antes de existir release.
- **Só `docker compose`**: resolve o ambiente local, não mostra operação (réplica, sonda, PDB, HPA).
- **Helm em vez de kustomize**: mais poder do que o caso pede; kustomize vem no `kubectl` e a
  sobreposição é o que basta para separar local de modelo.

## Consequências

- O repositório ganha a operação escrita: réplicas, sondas, orçamento de interrupção, autoscaling e
  limites de recurso revisáveis em PR.
- Quem aplica a sobreposição `producao` num cluster de verdade precisa antes: publicar a imagem no
  registry, criar o Secret e ter Ingress com TLS. Nada disso existe hoje.
- O HPA só mostra métrica com `metrics-server` no cluster; no kind ele vem desligado por padrão.
- A vitrine custa manutenção: manifesto de Kubernetes envelhece (versão de API, campo depreciado) e
  o `kustomize build` no CI é o que avisa.
- Reversível: apagar `server/k8s/` não muda nada do que roda hoje.
