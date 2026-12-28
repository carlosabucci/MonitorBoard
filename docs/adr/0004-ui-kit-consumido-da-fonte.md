# ADR 0004 — ui-kit consumido da fonte, sem build intermediário

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #182, #6, #80–#87

## Contexto

`packages/ui-kit` é onde vivem os tokens e os primitivos de interface do design
aprovado (Button, Card, Field, IconButton, Menu, Modal, Table). O app consome esse
pacote em `apps/desktop`.

O caminho padrão de biblioteca de componentes é publicar (ou pelo menos compilar
para `dist/`), com `exports` apontando para o build. Isso traz dois passos a mais
em todo ajuste visual: buildar o pacote e depois o app — e um `dist/` que pode
ficar velho em relação ao `src/`.

## Decisão

O app consome o ui-kit **direto do TypeScript fonte**, por alias:

- `vite.config.ts` → `@monitorboard/ui-kit` aponta para `packages/ui-kit/src/index.ts`;
- `tsconfig.json` → mesmo caminho em `paths`, para o `tsc` concordar com o Vite;
- o pacote não tem script de build nem `dist/`.

O preço aceito: o pacote precisa continuar sendo consumível por um bundler (nada
de sintaxe que só o build do pacote resolveria), e o `tsconfig` do app resolve
`react` e `react-dom` para uma cópia só — sem isso, o `@types/react` duplicado
recusa um `Ref` estruturalmente igual.

## Alternativas consideradas

- **Publicar no npm**: descartado. Pacote privado, um consumidor, e cada ajuste
  viraria versão + publish + bump.
- **Build para `dist/` no repositório**: descartado pelo `dist/` velho e pelo passo
  extra em cada mudança de token.
- **Workspace npm com `exports` para o `src`**: seria equivalente em efeito e
  resolve o mesmo problema; descartado junto com a discussão de workspaces no
  ADR 0002.

## Consequências

- Fica fácil: editar o kit e ver na tela na hora; um PR muda primitivo e tela.
- Fica difícil: erro de tipo no kit aparece no build do app, não no do kit; o teste
  do kit roda no projeto do app (e por isso as libs de teste são resolvidas de
  `apps/desktop/node_modules`, o que está documentado no `vite.config.ts`).
- Obrigatório: primitivo não conhece tela, rota nem API — só props.
