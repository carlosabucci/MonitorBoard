# ADR 0007 — Aviso alto de dependência é gate, não relatório

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #213, #214, #332, #24

## Contexto

O repositório é público e a API roda em produção. O Dependabot abre PRs sozinho e o
`Vulnerabilidade em dependência nova` já bloqueia CVE conhecido em dependência que
o PR acrescenta. O que não estava tratado era o estoque: avisos altos em
dependências que já estavam no projeto (build/lint e runtime), com parte deles
exigindo major.

Numa migração em curso (ADR 0006), deixar aviso alto acumular é pior: cada major
adiado fica mais caro de aplicar depois, e o `npm audit` deixa de ser sinal.

## Decisão

1. **Aviso alto não fica aberto.** Ou sobe a versão, ou entra um `overrides` no
   `package.json` com o motivo escrito, ou a dependência sai. A terceira opção é a
   preferida.
2. **Major sobe com o teste verde no mesmo PR** — e com nota no corpo do PR do que
   quebrou, quando quebra.
3. **Nenhum `npm audit fix --force`** como resposta: ele aplica major sem revisão.
4. O CI continua bloqueando CVE em dependência nova; a limpeza do estoque é feita
   em PR próprio, por área (app, api), para o diff ser revisável.

## Alternativas consideradas

- **Ignorar aviso alto em dependência de desenvolvimento** (build, lint): descartado
  como regra geral — é o vetor clássico de supply chain em CI, que roda com token.
  Caso a caso, com motivo escrito, é aceitável.
- **Fixar tudo em versão exata e atualizar por PR do Dependabot**: reduz o risco de
  surpresa, mas aumenta o volume de PR; hoje os ranges `^` ficam, com o lockfile
  como garantia.

## Consequências

- Fica fácil: `npm audit` volta a ser sinal; major não acumula.
- Fica difícil: PR de dependência passa a exigir teste rodando, e às vezes ajuste
  de código — não é mais um merge automático.
- Obrigatório: `overrides` sem comentário no PR é tratado como aviso aberto.
