//! Regras puras do casco: nada de I/O, nada de Tauri.
//!
//! Tudo que dá para decidir sem tocar no mundo de fora mora aqui, para poder ser
//! testado sem abrir janela (regra 1 do ADR 0010).

use std::path::PathBuf;

/// Devolve o caminho com a extensão `.csv`.
///
/// O filtro do diálogo é sugestão, não regra: quem digita um nome sem extensão
/// (ou troca a extensão) gravaria um arquivo que nenhum programa abre como CSV.
pub fn com_extensao_csv(caminho: PathBuf) -> PathBuf {
    let mut destino = caminho;
    if destino.extension().and_then(|extensao| extensao.to_str()) != Some("csv") {
        destino.set_extension("csv");
    }
    destino
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn nome_sem_extensao_recebe_csv() {
        assert_eq!(
            com_extensao_csv(PathBuf::from("/tmp/tarefas")),
            PathBuf::from("/tmp/tarefas.csv")
        );
    }

    #[test]
    fn extensao_trocada_vira_csv() {
        assert_eq!(
            com_extensao_csv(PathBuf::from("/tmp/tarefas.txt")),
            PathBuf::from("/tmp/tarefas.csv")
        );
    }

    #[test]
    fn extensao_certa_fica_como_esta() {
        assert_eq!(
            com_extensao_csv(PathBuf::from("/tmp/tarefas.csv")),
            PathBuf::from("/tmp/tarefas.csv")
        );
    }
}
