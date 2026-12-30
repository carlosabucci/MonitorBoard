//! Quem implementa as portas contra o mundo de fora: diálogo do sistema e disco.
//!
//! Só este módulo conhece `tauri_plugin_dialog` e `std::fs` (regra 3 do ADR 0010).

use std::path::{Path, PathBuf};

use tauri_plugin_dialog::DialogExt;

use crate::application::SalvarArquivo;

/// Porta `SalvarArquivo` pelo diálogo do sistema.
///
/// O download por âncora (`<a download>`) não grava nada no WebKitGTK sem um
/// handler de download no Rust, então a exportação em CSV do app empacotado
/// passa por aqui: abre o "salvar como", escreve e devolve o caminho.
pub struct ArquivoDoDialogo<'a> {
    app: &'a tauri::AppHandle,
}

impl<'a> ArquivoDoDialogo<'a> {
    pub fn new(app: &'a tauri::AppHandle) -> Self {
        Self { app }
    }
}

impl SalvarArquivo for ArquivoDoDialogo<'_> {
    fn escolher_destino(&self, nome_sugerido: &str) -> Result<Option<PathBuf>, String> {
        let escolhido = self
            .app
            .dialog()
            .file()
            .set_file_name(nome_sugerido)
            .add_filter("CSV", &["csv"])
            .blocking_save_file();

        match escolhido {
            None => Ok(None),
            Some(destino) => destino
                .into_path()
                .map(Some)
                .map_err(|erro| erro.to_string()),
        }
    }

    fn escrever(&self, destino: &Path, conteudo: &str) -> Result<(), String> {
        std::fs::write(destino, conteudo).map_err(|erro| erro.to_string())
    }
}
