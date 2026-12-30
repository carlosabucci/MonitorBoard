# Nível 1 — Contexto

Quem usa, o que é o MonitorBoard e o que fica fora dele.

```mermaid
C4Context
  title MonitorBoard — contexto

  Person(time, "Pessoa do time", "Usa o app no desktop ou no navegador: tarefas, projetos, pessoas, financeiro")
  Person(admin, "Quem administra", "Convida, atribui cargo, olha auditoria e financeiro")

  System(mb, "MonitorBoard", "App de gestão do time: tarefas, projetos, pessoas, calendário, comunicados, financeiro e relatórios")

  System_Ext(releases, "GitHub Releases", "Publica o bundle de atualização que o app busca")
  System_Ext(email, "Servidor de email", "Entrega convite, código de verificação e alerta de segurança")
  System_Ext(collector, "Coletor de métricas", "Lê /api/metrics no formato do Prometheus")

  Rel(time, mb, "usa", "HTTPS e IPC do desktop")
  Rel(admin, mb, "administra", "HTTPS")
  Rel(mb, releases, "consulta a versão mais recente", "HTTPS")
  Rel(mb, email, "envia convite, código e alerta", "SMTP")
  Rel(collector, mb, "raspa métricas", "HTTP, atrás de OBSERVABILITY_TOKEN")

  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

O que é externo, e por quê:

- **GitHub Releases**: o app não guarda servidor de atualização próprio; o
  manifesto e o bundle saem de lá (`/api/v1/updates/latest` só repassa o
  manifesto quando o caminho local está configurado).
- **Servidor de email**: convite, verificação de cadastro, troca de senha e
  alerta de 2FA passam por SMTP configurado por variável de ambiente.
- **Coletor de métricas**: fica fora do app de propósito; o `/api/metrics` é
  texto do Prometheus e só responde com token.
