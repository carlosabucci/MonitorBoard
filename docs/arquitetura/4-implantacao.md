# Implantação

O que roda em cada lugar. Três ambientes, um desenho só.

```mermaid
C4Deployment
  title MonitorBoard — implantação

  Deployment_Node(maquina, "Máquina de quem usa", "Windows, macOS ou Linux") {
    Container(casco, "Casco Tauri", "Rust + WebView", "Janela nativa; guarda a sessão do sistema")
    Container(ui, "UI compilada", "HTML + JS + CSS", "Servida de dentro do casco")
  }

  Deployment_Node(local, "Container local", "Docker Compose") {
    Container(apiLocal, "API Nest", "Node 22", "Porta 3000, /api/v1")
    Container(webLocal, "Web", "Vite", "Porta 5173, para desenvolver no navegador")
    ContainerDb(dbLocal, "Postgres", "PostgreSQL 16", "Volume nomeado")
    ContainerDb(cacheLocal, "Redis", "Redis 7", "Cache e limite")
    Container(migrate, "Migração", "Prisma migrate", "Roda uma vez e sai")
  }

  Deployment_Node(render, "Render", "Serviço gerenciado") {
    Container(apiProd, "API Nest", "Node 22", "https://monitorboard-api.onrender.com/api/v1")
    ContainerDb(dbProd, "Postgres gerenciado", "PostgreSQL", "Backup diário")
  }

  Deployment_Node(gh, "GitHub", "Repositório e Releases") {
    Container(ci, "CI", "GitHub Actions", "Estrutura, tipos, testes, requisitos, segredos")
    Container(rel, "Releases", "GitHub", "Manifesto e bundle do updater")
  }

  Rel(ui, apiProd, "chama em produção", "HTTPS/JSON")
  Rel(ui, apiLocal, "chama em desenvolvimento", "HTTP/JSON")
  Rel(apiProd, dbProd, "lê e grava", "TCP")
  Rel(apiLocal, dbLocal, "lê e grava", "TCP")
  Rel(apiLocal, cacheLocal, "cache", "TCP")
  Rel(migrate, dbLocal, "aplica o schema", "TCP")
  Rel(casco, rel, "busca atualização", "HTTPS")
  Rel(ci, rel, "publica", "HTTPS")
```

Regras que valem nos três:

- **Nada de serviço pago** além do Render já existente: o ambiente local sobe
  inteiro com `npm run ambiente` (Compose), e é o mesmo schema do Postgres.
- **A migração roda antes da API**, e uma vez só: no Compose é o serviço
  `migrate`, que termina e sai.
- **Produção desliga o Swagger por padrão** e só liga com variável explícita.
- **A atualização vem do GitHub Releases**, não de um servidor próprio.
