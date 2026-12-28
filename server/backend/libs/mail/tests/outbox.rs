//! O outbox grava cada mensagem num arquivo e não entrega nada.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::path::PathBuf;

use monitorboard_domain::MailTransport;
use monitorboard_mail::OutboxMailer;

fn diretorio(nome: &str) -> PathBuf {
    let unico = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("outbox-{nome}-{unico}"));

    std::fs::create_dir_all(&dir).unwrap();
    dir
}

#[tokio::test]
async fn each_message_lands_in_its_own_file() {
    let dir = diretorio("dois");
    let mailer = OutboxMailer::new(&dir);

    mailer
        .send("ana@teste.local", "Assunto", "corpo da mensagem")
        .await
        .unwrap();
    mailer
        .send("bruno@teste.local", "Outro assunto", "outro corpo")
        .await
        .unwrap();

    let mut arquivos: Vec<String> = std::fs::read_dir(&dir)
        .unwrap()
        .map(|entrada| entrada.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    arquivos.sort();

    assert_eq!(
        arquivos.len(),
        2,
        "duas mensagens, dois arquivos: {arquivos:?}"
    );
    assert!(
        arquivos
            .iter()
            .all(|nome| std::path::Path::new(nome).extension() == Some(std::ffi::OsStr::new("eml")))
    );

    let conteudo = std::fs::read_to_string(dir.join(&arquivos[0])).unwrap();
    assert!(conteudo.contains("To: "));
    assert!(conteudo.contains("Subject: "));

    std::fs::remove_dir_all(&dir).unwrap();
}

#[tokio::test]
async fn the_message_keeps_the_recipient_subject_and_body() {
    let dir = diretorio("um");
    let mailer = OutboxMailer::new(&dir);

    mailer
        .send("ana@teste.local", "Seu código", "123456")
        .await
        .unwrap();

    let arquivo = std::fs::read_dir(&dir)
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let conteudo = std::fs::read_to_string(arquivo).unwrap();

    assert!(conteudo.contains("To: ana@teste.local"));
    assert!(conteudo.contains("Subject: Seu código"));
    assert!(conteudo.contains("123456"));

    std::fs::remove_dir_all(&dir).unwrap();
}

#[tokio::test]
async fn the_outbox_creates_the_directory_on_the_first_send() {
    let dir = diretorio("cria").join("ainda-nao-existe");
    let mailer = OutboxMailer::new(&dir);

    mailer.send("ana@teste.local", "Oi", "corpo").await.unwrap();

    assert!(dir.is_dir());

    std::fs::remove_dir_all(dir.parent().unwrap()).unwrap();
}
