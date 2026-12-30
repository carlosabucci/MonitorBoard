#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! Entrada do app: só o empacotamento. O contexto do Tauri nasce aqui, porque é
//! esta pasta que tem o `tauri.conf.json`; o resto do casco mora em
//! `crates/shell`. A versão e o ícone da bandeja vêm daqui para o casco não
//! precisar conhecer o manifesto.

fn main() {
    monitorboard_shell::run(
        tauri::generate_context!(),
        include_bytes!("../icons/32branco.png").to_vec(),
        env!("CARGO_PKG_VERSION"),
    )
}
