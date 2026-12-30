#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! Entrada do app: só o empacotamento. O contexto do Tauri nasce aqui, porque é
//! esta pasta que tem o `tauri.conf.json`; o resto do casco mora em
//! `crates/shell`. A versão e o ícone da bandeja vêm daqui para o casco não
//! precisar conhecer o manifesto.
//!
//! O ícone usa `include_image!`: o PNG é decodificado em tempo de compilação
//! para RGBA, então um arquivo inválido quebra o build em vez de a bandeja
//! subir sem ícone. (Ele mora nesta pasta, e não em `crates/shell`, porque é o
//! caminho que o empacotamento conhece.)

fn main() {
    monitorboard_shell::run(
        tauri::generate_context!(),
        tauri::include_image!("../icons/32branco.png"),
        env!("CARGO_PKG_VERSION"),
    )
}
