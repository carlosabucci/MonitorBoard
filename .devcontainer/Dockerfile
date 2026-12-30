# Ambiente de desenvolvimento do MonitorBoard num container (#873).
#
# Base: Node 22, a mesma versão do `.nvmrc` e do CI. O Rust e o Docker entram
# por feature do devcontainer (`devcontainer.json`), para a versão do rustup não
# ficar fixada duas vezes.
FROM mcr.microsoft.com/devcontainers/javascript-node:22-bookworm

# Dependências de sistema do Tauri 2 no Linux — a mesma lista que o job do
# Tauri instala no CI. Sem elas o `cargo build` do casco quebra no meio da
# compilação de `webkit2gtk-sys`, com um erro que não diz o que faltou.
RUN apt-get update && export DEBIAN_FRONTEND=noninteractive \
  && apt-get install -y --no-install-recommends \
    libwebkit2gtk-4.1-dev \
    libgtk-3-dev \
    libayatana-appindicator3-dev \
    librsvg2-dev \
    libssl-dev \
    pkg-config \
    build-essential \
    patchelf \
    file \
  && apt-get clean && rm -rf /var/lib/apt/lists/*
