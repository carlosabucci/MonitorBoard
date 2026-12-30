use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WindowEvent,
};

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
fn toggle_autostart(enabled: bool) -> Result<(), String> {
    println!("Autostart toggled: {}", enabled);
    Ok(())
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
fn open_devtools(window: tauri::WebviewWindow) {
    window.open_devtools();
}

/// Salva um arquivo de texto escolhido pelo usuário, pelo diálogo do sistema.
///
/// O download por âncora (`<a download>`) não grava nada no WebKitGTK sem um
/// handler de download no Rust, então a exportação em CSV do app empacotado
/// passa por aqui: abre o "salvar como", escreve e devolve o caminho. `None`
/// quando a pessoa cancela — cancelar não é erro.
#[tauri::command]
async fn salvar_csv(
    app: tauri::AppHandle,
    nome: String,
    conteudo: String,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let escolhido = app
        .dialog()
        .file()
        .set_file_name(&nome)
        .add_filter("CSV", &["csv"])
        .blocking_save_file();

    let Some(destino) = escolhido else {
        return Ok(None);
    };

    let mut caminho = destino.into_path().map_err(|e| e.to_string())?;
    // O filtro do diálogo é sugestão, não regra: se a pessoa digitar um nome
    // sem extensão (ou trocar a extensão), o arquivo sairia sem `.csv`.
    if caminho.extension().and_then(|e| e.to_str()) != Some("csv") {
        caminho.set_extension("csv");
    }
    std::fs::write(&caminho, conteudo).map_err(|e| e.to_string())?;
    Ok(Some(caminho.display().to_string()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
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
            toggle_autostart,
            get_app_version,
            open_devtools,
            salvar_csv,
        ])
        .setup(|app| {
            let open_item = MenuItemBuilder::with_id("open", "Abrir MonitorBoard").build(app)?;
            let check_updates =
                MenuItemBuilder::with_id("check_updates", "Verificar atualizações").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Sair").build(app)?;
            let menu = MenuBuilder::new(app)
                .items(&[&open_item, &check_updates, &quit_item])
                .build()?;

            TrayIconBuilder::new()
                .icon(tauri::include_image!("icons/32branco.png"))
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
        .run(tauri::generate_context!())
        .expect("failed to run monitorboard");
}
