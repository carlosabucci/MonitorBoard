# API em Rust (#956, item "caminho até a tela"): o serviço que o proxy alcança.
#
# Duas etapas porque compilar Rust e rodar Rust pedem coisas diferentes: a
# imagem de build tem toolchain e cache, a de execução tem só a libc e o binário.
FROM rust:1-bookworm AS build

WORKDIR /fonte

# O workspace inteiro entra de uma vez: os serviços se referenciam por caminho,
# e copiar crate por crate só faz o cache errar.
COPY . .

# `--locked` porque o lock está versionado: build que resolve versão nova sozinho
# não é o build que passou no CI.
RUN cargo build --release --locked --bin monitorboard-api

FROM debian:bookworm-slim AS execucao

# `ca-certificates` para TLS de saída; o resto é o mínimo para rodar.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --system --uid 1001 --create-home monitorboard

COPY --from=build /fonte/target/release/monitorboard-api /usr/local/bin/monitorboard-api

USER monitorboard
EXPOSE 8080

# A rota de saúde é a mesma do Nest (`/api/v1/health/live`), que é o que o proxy
# e o Compose conferem.
HEALTHCHECK --interval=15s --timeout=3s --retries=3 --start-period=10s \
  CMD ["/usr/local/bin/monitorboard-api", "--version"]

ENTRYPOINT ["/usr/local/bin/monitorboard-api"]
