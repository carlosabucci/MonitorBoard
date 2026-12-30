//! Ações do casco que a bandeja e os atalhos globais compartilham (#868).
//!
//! A regra aqui é simples e é o motivo deste módulo existir separado: **o menu
//! e o atalho fazem a mesma coisa**. Sem isso, o item da bandeja e o atalho
//! viram dois caminhos que envelhecem em ritmos diferentes, e um deles para de
//! funcionar sem ninguém notar.
//!
//! Nada aqui depende de runtime do Tauri: é mapa de id para ação, e é o que os
//! testes exercitam sem abrir janela.

/// O que o casco pode fazer a pedido da pessoa, venha do menu ou do teclado.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Acao {
    /// Mostrar a janela (e trazer para a frente).
    Abrir,
    /// Mostrar/esconder: é o que o atalho global faz com a janela fechada.
    AlternarJanela,
    /// Abrir a tela de tarefas já no formulário de criação.
    NovaTarefa,
    /// Abrir a paleta de comandos (Ctrl+K dentro do app).
    Paleta,
    /// Ligar/desligar o silêncio das notificações do sistema.
    AlternarSilencio,
    /// Pedir ao app que procure atualização.
    VerificarAtualizacoes,
    /// Fechar o app de vez (a janela fechando só esconde).
    Sair,
}

/// Id do item de menu → ação. Ids desconhecidos não fazem nada.
pub fn acao_do_menu(id: &str) -> Option<Acao> {
    match id {
        "open" => Some(Acao::Abrir),
        "new_task" => Some(Acao::NovaTarefa),
        "palette" => Some(Acao::Paleta),
        "toggle_silence" => Some(Acao::AlternarSilencio),
        "check_updates" => Some(Acao::VerificarAtualizacoes),
        "quit" => Some(Acao::Sair),
        _ => None,
    }
}

/// Atalho global → ação. As combinações usam `Shift` porque `Ctrl+K` sozinho é
/// da paleta **dentro** do app; um atalho global que roube `Ctrl+K` do sistema
/// inteiro é hostil.
pub fn acao_do_atalho(atalho: &str) -> Option<Acao> {
    match atalho {
        "CmdOrCtrl+Shift+M" => Some(Acao::AlternarJanela),
        "CmdOrCtrl+Shift+N" => Some(Acao::NovaTarefa),
        "CmdOrCtrl+Shift+K" => Some(Acao::Paleta),
        _ => None,
    }
}

/// Os atalhos que o casco registra na subida, na ordem em que aparecem.
pub const ATALHOS_PADRAO: [&str; 3] = [
    "CmdOrCtrl+Shift+M",
    "CmdOrCtrl+Shift+N",
    "CmdOrCtrl+Shift+K",
];

/// Evento que o app web escuta para cada ação que vem do casco.
pub fn evento_da_acao(acao: Acao) -> Option<&'static str> {
    match acao {
        Acao::Abrir | Acao::AlternarJanela => None,
        Acao::NovaTarefa => Some("casco:nova-tarefa"),
        Acao::Paleta => Some("casco:paleta"),
        Acao::AlternarSilencio => Some("casco:alternar-silencio"),
        Acao::VerificarAtualizacoes => Some("check-updates"),
        Acao::Sair => None,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn todo_item_do_menu_tem_acao() {
        for id in [
            "open",
            "new_task",
            "palette",
            "toggle_silence",
            "check_updates",
            "quit",
        ] {
            assert!(acao_do_menu(id).is_some(), "item sem ação: {id}");
        }
    }

    #[test]
    fn item_desconhecido_nao_faz_nada() {
        assert_eq!(acao_do_menu("qualquer_coisa"), None);
    }

    #[test]
    fn menu_e_atalho_levam_a_mesma_acao() {
        assert_eq!(acao_do_menu("new_task"), Some(Acao::NovaTarefa));
        assert_eq!(acao_do_atalho("CmdOrCtrl+Shift+N"), Some(Acao::NovaTarefa));

        assert_eq!(acao_do_menu("palette"), Some(Acao::Paleta));
        assert_eq!(acao_do_atalho("CmdOrCtrl+Shift+K"), Some(Acao::Paleta));
    }

    #[test]
    fn atalho_padrao_nao_rouba_ctrl_k_do_sistema() {
        // `Ctrl+K` sozinho é da paleta dentro do app; o global exige Shift.
        assert!(acao_do_atalho("CmdOrCtrl+K").is_none());
    }

    #[test]
    fn todo_atalho_padrao_tem_acao_e_nao_se_repete() {
        let mut vistos = std::collections::HashSet::new();
        for atalho in ATALHOS_PADRAO {
            assert!(
                acao_do_atalho(atalho).is_some(),
                "atalho sem ação: {atalho}"
            );
            assert!(vistos.insert(atalho), "atalho repetido: {atalho}");
        }
    }

    #[test]
    fn acao_que_mexe_na_janela_nao_manda_evento() {
        assert_eq!(evento_da_acao(Acao::Abrir), None);
        assert_eq!(evento_da_acao(Acao::AlternarJanela), None);
        assert_eq!(evento_da_acao(Acao::Sair), None);
    }

    #[test]
    fn acao_de_tela_manda_evento() {
        assert_eq!(evento_da_acao(Acao::NovaTarefa), Some("casco:nova-tarefa"));
        assert_eq!(evento_da_acao(Acao::Paleta), Some("casco:paleta"));
        assert_eq!(
            evento_da_acao(Acao::AlternarSilencio),
            Some("casco:alternar-silencio")
        );
    }
}
