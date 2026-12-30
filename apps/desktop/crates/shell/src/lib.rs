//! O casco do MonitorBoard: janela, bandeja, autostart, store e updater.
//!
//! Este crate é o código do casco (ADR 0010). O empacotamento — manifesto,
//! `tauri.conf.json`, ícones e capabilities — mora em `bundle/`, que chama
//! [`run`] com o contexto, o ícone da bandeja e a versão do app.

pub mod adapters;
pub mod application;
pub mod commands;

use std::sync::OnceLock;

use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WindowEvent,
};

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
        .invoke_handler(tauri::generate_handler![
            commands::toggle_autostart,
            commands::get_app_version,
            commands::open_devtools,
            commands::salvar_csv,
        ])
        .setup(move |app| {
            let open_item = MenuItemBuilder::with_id("open", "Abrir MonitorBoard").build(app)?;
            let check_updates =
                MenuItemBuilder::with_id("check_updates", "Verificar atualizações").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Sair").build(app)?;
            let menu = MenuBuilder::new(app)
                .items(&[&open_item, &check_updates, &quit_item])
                .build()?;

            TrayIconBuilder::new()
                .icon(icone)
                .menu(&menu)
                .tooltip("MonitorBoard - Inserth")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => show_main_window(app),
                    "check_updates" => {
                        show_main_window(app);
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.emit("check-updates", ());
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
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
