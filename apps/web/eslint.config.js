import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "coverage"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      // TODO(#43): religar em "error" para o app inteiro quando as telas
      // antigas (PageReports, PageFinances...) saírem. A camada de API já está
      // tipada e tem a regra ligada no bloco abaixo.
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    // Stories e config do Storybook (#830): exportam `meta` e `render`, que não
    // são componentes — a regra de fast refresh não vale aqui.
    files: ["**/*.stories.{ts,tsx}", ".storybook/**/*.{ts,tsx}"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // A camada de API não tem mais `any` (#43). Fica travado aqui: `any` novo
    // neste arquivo reprova o lint, em vez de voltar silenciosamente.
    files: ["src/api.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "error" },
  },
);
