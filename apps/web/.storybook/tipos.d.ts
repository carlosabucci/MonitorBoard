/// <reference types="vite/client" />

// O `tsconfig.storybook.json` é um projeto separado: sem esta referência, os
// imports de `.png` e `.css` do ui-kit não têm tipo aqui (o app declara isso em
// `src/vite-env.d.ts`, que não entra neste include).
