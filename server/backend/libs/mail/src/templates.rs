//! Corpo das mensagens, com o texto que o app espera ler.
//!
//! O Nest monta HTML; aqui o corpo é texto simples com o mesmo conteúdo, e o assunto
//! é o mesmo. Quando o adapter SMTP entrar, o HTML pode ser adicionado sem mexer em
//! quem chama: o contrato é destinatário, assunto e corpo.

/// Código de verificação do registro.
#[must_use]
pub fn verification_code(name: &str, code: &str) -> (String, String) {
    let assunto = "Seu código de verificação".to_owned();
    let corpo = format!(
        "Olá, {name}.\n\n\
         Seu código de verificação é {code}.\n\n\
         Ele vale por 10 minutos. Se você não pediu este cadastro, ignore esta mensagem.\n"
    );

    (assunto, corpo)
}

/// Boas-vindas depois que a conta é criada.
#[must_use]
pub fn welcome(name: &str) -> (String, String) {
    let assunto = "Bem-vindo ao MonitorBoard".to_owned();
    let corpo = format!(
        "Olá, {name}.\n\n\
         Sua conta foi criada e o e-mail está confirmado.\n\
         Um administrador precisa atribuir seu cargo antes que você use o sistema.\n"
    );

    (assunto, corpo)
}

/// Link para criar uma senha nova.
#[must_use]
pub fn password_reset(name: &str, url: &str) -> (String, String) {
    let assunto = "Redefinição de senha".to_owned();
    let corpo = format!(
        "Olá, {name}.\n\n\
         Recebemos um pedido para redefinir a senha da sua conta.\n\
         Abra o link para criar uma nova senha: {url}\n\n\
         O link vale por 1 hora. Se você não pediu, ignore esta mensagem: a senha atual continua valendo.\n"
    );

    (assunto, corpo)
}

/// Aviso de que a senha mudou.
#[must_use]
pub fn password_changed(name: &str, reason: &str) -> (String, String) {
    let assunto = "Sua senha foi alterada".to_owned();
    let corpo = format!(
        "Olá, {name}.\n\n\
         A senha da sua conta foi alterada ({reason}). As sessões abertas foram encerradas.\n\n\
         Se não foi você, peça a redefinição agora e avise um administrador.\n"
    );

    (assunto, corpo)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{password_changed, password_reset, verification_code, welcome};

    #[test]
    fn the_verification_code_carries_the_code_and_the_name() {
        let (assunto, corpo) = verification_code("Ana", "123456");

        assert_eq!(assunto, "Seu código de verificação");
        assert!(corpo.contains("123456"));
        assert!(corpo.contains("Ana"));
        assert!(corpo.contains("10 minutos"));
    }

    #[test]
    fn the_reset_carries_the_link_and_the_one_hour() {
        let (assunto, corpo) =
            password_reset("Ana", "http://localhost:5173/reset-password?token=abc");

        assert_eq!(assunto, "Redefinição de senha");
        assert!(corpo.contains("Ana"));
        assert!(corpo.contains("token=abc"));
        assert!(corpo.contains("1 hora"));
    }

    #[test]
    fn the_changed_notice_says_why_and_that_the_sessions_ended() {
        let (assunto, corpo) = password_changed("Ana", "redefinição por e-mail");

        assert_eq!(assunto, "Sua senha foi alterada");
        assert!(corpo.contains("redefinição por e-mail"));
        assert!(corpo.contains("sessões"));
    }

    #[test]
    fn the_welcome_says_the_role_is_still_missing() {
        let (assunto, corpo) = welcome("Ana");

        assert_eq!(assunto, "Bem-vindo ao MonitorBoard");
        assert!(corpo.contains("cargo"));
    }
}
