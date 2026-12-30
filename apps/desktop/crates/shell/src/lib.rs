//! O casco do MonitorBoard: janela, bandeja, autostart, store e updater.
//!
//! Este crate é o código do casco (ADR 0010). O empacotamento — manifesto,
//! `tauri.conf.json`, ícones e capabilities — mora em `bundle/`, que chama
//! [`run`] com o contexto, o ícone da bandeja e a versão do app.

pub mod acoes;
pub mod adapters;
pub mod application;
pub mod commands;

use std::sync::OnceLock;

use acoes::{acao_do_atalho, acao_do_menu, evento_da_acao, Acao, ATALHOS_PADRAO};
use tauri::{
    menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Versão do app, informada pelo `bundle/`: é lá que mora a versão do pacote.
static VERSAO: OnceLock<String> = OnceLock::new();

/// Versão do app para o comando `get_app_version`.
pub(crate) fn versao() -> String {
    VERSAO.get().cloned().unwrap_or_default()
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn hide_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

/// O único lugar que sabe o que cada ação faz. Bandeja e atalho global passam
/// por aqui — é o que garante que os dois continuem fazendo a mesma coisa.
pub fn executar_acao(app: &tauri::AppHandle, acao: Acao) {
    match acao {
        Acao::Abrir => show_main_window(app),
        Acao::AlternarJanela => {
            let visivel = app
                .get_webview_window("main")
                .and_then(|janela| janela.is_visible().ok())
                .unwrap_or(false);
            if visivel {
                hide_main_window(app);
            } else {
                show_main_window(app);
            }
        }
        Acao::Sair => app.exit(0),
        Acao::VerificarAtualizacoes => {
            show_main_window(app);
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.emit("check-updates", ());
            }
        }
        outra => {
            // Ação de tela: a janela precisa estar à vista para a pessoa ver o
            // que o atalho fez.
            show_main_window(app);
            let janela = app.get_webview_window("main");
            if let (Some(window), Some(evento)) = (janela, evento_da_acao(outra)) {
                let _ = window.emit(evento, ());
            }
        }
    }
}

/// Sobe o app com as janelas, a bandeja e os plugins do casco.
///
/// `contexto` vem do `tauri::generate_context!()` do `bundle/` (é lá que mora o
/// `tauri.conf.json`), `icone` é o ícone da bandeja já decodificado pelo
/// `tauri::include_image!()` de lá e `versao_do_app` é a versão do pacote
/// empacotado.
pub fn run(
    contexto: tauri::Context<tauri::Wry>,
    icone: tauri::image::Image<'static>,
    versao_do_app: &str,
) {
    let _ = VERSAO.set(versao_do_app.to_string());

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            commands::toggle_autostart,
            commands::get_app_version,
            commands::open_devtools,
            commands::salvar_csv,
            commands::trocar_atalho,
        ])
        .setup(move |app| {
            // Os rótulos são os mesmos do dicionário do app (`packages/i18n`);
            // aqui ficam em português porque é o idioma do casco, e trocar o
            // idioma do menu exigiria o store antes da janela existir.
            let open_item = MenuItemBuilder::with_id("open", "Abrir MonitorBoard").build(app)?;
            let new_task = MenuItemBuilder::with_id("new_task", "Nova tarefa").build(app)?;
            let palette = MenuItemBuilder::with_id("palette", "Paleta de comandos").build(app)?;
            let silence =
                CheckMenuItemBuilder::with_id("toggle_silence", "Modo silencioso").build(app)?;
            let check_updates =
                MenuItemBuilder::with_id("check_updates", "Verificar atualizações").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Sair").build(app)?;
            let menu = MenuBuilder::new(app)
                .items(&[&open_item, &new_task, &palette])
                .separator()
                .items(&[&silence])
                .separator()
                .items(&[&check_updates, &quit_item])
                .build()?;

            // Atalhos globais: funcionam com a janela fechada, que é o ponto.
            // Falha ao registrar (combinação já tomada por outro app) não pode
            // impedir o app de subir — o menu continua lá.
            let atalhos = app.global_shortcut();
            for atalho in ATALHOS_PADRAO {
                let resultado = atalhos.on_shortcut(atalho, move |app, _atalho, evento| {
                    if evento.state() == ShortcutState::Pressed {
                        if let Some(acao) = acao_do_atalho(atalho) {
                            executar_acao(app, acao);
                        }
                    }
                });
                if let Err(erro) = resultado {
                    eprintln!("atalho global {atalho} não registrado: {erro}");
                }
            }

            TrayIconBuilder::new()
                .icon(icone)
                .menu(&menu)
                .tooltip("MonitorBoard - Inserth")
                .on_menu_event(|app, event| {
                    if let Some(acao) = acao_do_menu(event.id().as_ref()) {
                        executar_acao(app, acao);
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.hide();
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(contexto)
        .expect("failed to run monitorboard");
}
