# Varredura de segredo no histórico

Registro da varredura única pedida pela #855. O gate (CI no diff do PR e hook no
commit) está em `.github/workflows/segredos.yml` e em `lefthook.yml`; este
documento é sobre a passada **no histórico**, que se faz uma vez.

## Quando e com o quê

- **Data**: 30/12/2026.
- **Ferramenta**: `gitleaks 8.30.1`.
- **Configuração**: `.gitleaks.toml` do repositório (regras padrão + allowlist
  com motivo em cada exceção).
- **Escopo**: a história da `main`, com `--redact` — valor de segredo não vai
  para log nem para relatório em nenhum modo.

```bash
gitleaks git . --config .gitleaks.toml --redact --no-banner \
  --report-format json --report-path /tmp/leaks.json \
  --log-opts="origin/main"
```

## Resultado

**Um achado**, e ele é falso positivo:

| Regra | Arquivo | Commit | O que é |
| --- | --- | --- | --- |
| `generic-api-key` | `.github/workflows/ci.yml` | `0a595e5a` | `JWT_SECRET` do job de banco, dentro do bloco que abre com "Valores de teste" — valor de mentira, público no próprio repositório, existe só para a API subir no runner |

Nenhum segredo real no histórico. Nada a rotacionar.

## O que mudou por causa dele

`.gitleaks.toml` ganhou uma allowlist **por regra e por arquivo**
(`generic-api-key` em `.github/workflows/ci.yml`), com o motivo escrito ao lado.
Allowlist por valor obrigaria a repetir o valor dentro do arquivo de configuração
da varredura, que é exatamente o que não se quer ali.

Depois da mudança, a mesma varredura volta **zero achados**.

## Duas notas de contexto

- **O histórico foi reescrito em 30/12/2026** (limpeza de autor). A varredura
  vale para a `main` como ela está hoje; commits que existiam antes do rewrite e
  não estão mais em nenhuma referência não fazem parte deste resultado.
- **Cobertura de commits**: a ferramenta contou 331 commits escaneados numa
  `main` de 633. Não consegui explicar a diferença, então registro como
  limitação em vez de arredondar para "histórico inteiro": o que fecha a lacuna
  é o gate, que roda em todo PR (diff) e em todo commit (staged), e este registro
  é a foto do passado.
