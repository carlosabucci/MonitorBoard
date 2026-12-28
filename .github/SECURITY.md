# Política de segurança

## Versões suportadas

O MonitorBoard está em desenvolvimento ativo. Só a `main` recebe correção de segurança.

| Versão | Suporte |
| --- | --- |
| `main` | ✅ |
| qualquer outra branch ou release antiga | ❌ |

## Como reportar uma vulnerabilidade

**Não abra issue pública.** Use o canal privado do GitHub:

1. Vá em [Security → Advisories → Report a vulnerability](https://github.com/carlosabucci/MonitorBoard/security/advisories/new).
2. Descreva o problema com o máximo de detalhe: versão ou commit, passos para reproduzir, impacto e, se tiver, uma prova de conceito.
3. Se o problema envolver terceiros, diga quem é afetado e se você já avisou alguém.

Você recebe uma resposta em até **72 horas** com o próximo passo. Se o relato for aceito, a correção entra na `main` e o advisory é publicado depois que a versão corrigida estiver disponível.

## Escopo

Dentro do escopo:

- API (`monitorboard-backend`): autenticação, autorização, validação de entrada, exposição de dados
- App (`monitorboard-frontend`): XSS, injeção, vazamento de token no cliente, permissões do Tauri
- Configuração: CI, Dependabot, segredos, permissões do repositório

Fora do escopo:

- Engenharia social e phishing
- Ataque de negação de serviço volumétrico
- Vulnerabilidade em dependência sem caminho de exploração no projeto (reporte mesmo assim, mas como informativo)
- Falha que exige acesso físico ao computador com o app já desbloqueado

## O que o projeto já faz

- Dependabot semanal para npm, Cargo e GitHub Actions, com major ignorado de propósito (major entra por decisão, não por bot)
- Dependabot security updates ligado
- Secret scanning e push protection ligados
- CodeQL nas linguagens que ele cobre, rodando em PR e semanalmente
- Revisão de dependência em todo PR que mexe em `package.json` ou `Cargo.toml`
- Nenhum segredo no repositório: `.env` fora do git, chave só em variável de ambiente

## Crédito

Quem reportar um problema válido é citado no advisory, se quiser.
