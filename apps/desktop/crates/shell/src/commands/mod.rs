//! Entrada dos comandos que a UI chama: valida o argumento e delega.
//!
//! A webview não é confiável, então todo argumento é conferido aqui — e regra de
//! negócio não mora neste módulo (regras 4 e 5 do ADR 0010).

use crate::acoes::{acao_do_papel, validar_atalho};
use crate::adapters::ArquivoDoDialogo;
use crate::application;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Liga e desliga o início automático com o sistema.
#[tauri::command]
pub fn toggle_autostart(habilitado: bool) -> Result<(), String> {
    println!("Autostart toggled: {}", habilitado);
    Ok(())
}

/// Versão do app empacotado, a mesma do `tauri.conf.json`.
#[tauri::command]
pub fn get_app_version() -> String {
    crate::versao()
}

/// Abre o DevTools da janela (o atalho F12 da UI chama isto).
#[tauri::command]
pub fn open_devtools(janela: tauri::WebviewWindow) {
    janela.open_devtools();
}

/// Salva um arquivo de texto escolhido pela pessoa, pelo diálogo do sistema.
///
/// Devolve o caminho gravado, ou `None` quando ela cancela.
#[tauri::command]
pub async fn salvar_csv(
    app: tauri::AppHandle,
    nome: String,
    conteudo: String,
) -> Result<Option<String>, String> {
    if nome.trim().is_empty() {
        return Err("nome do arquivo vazio".to_string());
    }
    let porta = ArquivoDoDialogo::new(&app);
    application::salvar_csv(&porta, &nome, &conteudo)
}

/// Troca um atalho global: remove o antigo e registra o novo (#868).
///
/// A ordem importa e é o ponto do comando: **se o novo não registrar, o antigo
/// volta**. Sem isso, um atalho que o sistema já tomou deixaria a pessoa sem
/// atalho nenhum e sem entender por quê — atalho órfão, ou pior, nenhum.
#[tauri::command]
pub fn trocar_atalho(
    app: tauri::AppHandle,
    papel: String,
    antigo: String,
    novo: String,
) -> Result<(), String> {
    validar_atalho(&novo)?;
    let acao = acao_do_papel(&papel).ok_or_else(|| format!("papel desconhecido: {papel}"))?;
    if antigo.trim() == novo.trim() {
        return Ok(());
    }

    let atalhos = app.global_shortcut();
    // Remover o que não existe não é erro: a preferência pode ter sido gravada
    // sem o registro ter acontecido (app fechado antes).
    let _ = atalhos.unregister(antigo.as_str());

    let resultado = atalhos.on_shortcut(novo.as_str(), move |app, _atalho, evento| {
        if evento.state() == ShortcutState::Pressed {
            crate::executar_acao(app, acao);
        }
    });

    if let Err(erro) = resultado {
        // Devolve o antigo ao lugar para não deixar a pessoa sem atalho.
        let _ = atalhos.on_shortcut(antigo.as_str(), move |app, _atalho, evento| {
            if evento.state() == ShortcutState::Pressed {
                crate::executar_acao(app, acao);
            }
        });
        return Err(format!("não foi possível registrar {novo}: {erro}"));
    }
    Ok(())
}
