# Storybook do ui-kit

O catálogo dos primitivos do design aprovado: cada componente com a sua página de
documentação (props, tipos, valores padrão) e uma story por estado que existe no
código. É onde se vê o `Button` em todas as variantes e o `Field` com erro sem
precisar abrir a tela onde eles aparecem.

## Rodar

```bash
npm --prefix apps/web ci          # uma vez
npm --prefix apps/web run storybook        # http://localhost:6006
npm --prefix apps/web run build-storybook  # estático em apps/web/storybook-static
npm --prefix apps/web run storybook:tipos  # tsc nas stories e na config
```

## Onde mora cada coisa

```
apps/web/.storybook/main.ts     config: stories, addons e os aliases do app
apps/web/.storybook/preview.tsx tema (claro/escuro), tokens e o ToastProvider
packages/ui-kit/src/<Comp>/<Comp>.stories.tsx   a story, ao lado do teste
```

O kit é consumido da fonte (ADR 0004): o Storybook lê `packages/ui-kit/src` como
o app lê, sem build intermediário. Os aliases e o `define` vêm do
`apps/web/vite.config.ts`, importado pela config — não existe uma segunda lista
de aliases para divergir.

## Adicionar uma story

1. Crie `<Comp>.stories.tsx` na pasta do componente, ao lado de `<Comp>.tsx`.
2. `title: "Primitivos/<Comp>"` para primitivo, `"Composição/<Comp>"` para peça
   montada com outros primitivos.
3. `tags: ["autodocs"]` — é o que gera a página de documentação.
4. Uma story por estado real: variante, tamanho, carregando, erro, vazio. Estado
   que o componente não tem não vira story.
5. Texto em português, como o resto do repositório; a story não passa pelo
   dicionário (não é tela).

## Tema

A barra de ferramentas troca claro/escuro. O decorator escreve `data-theme` no
`<html>` como o app faz, e os tokens `--p-*` vêm de `src/App.css` e
`src/casca.css`, importados no `preview.tsx`.

## No CI

O workflow `Storybook` constrói o estático e guarda como artefato. Não publica em
lugar nenhum: sem deploy, como o resto do repositório.
