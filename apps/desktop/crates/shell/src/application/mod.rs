//! Casos de uso do casco e as portas que eles usam.
//!
//! Aqui não entra `tauri`: o caso de uso fala com a porta, e quem implementa a
//! porta contra o mundo de fora é `adapters` (regras 2 e 3 do ADR 0010).

use std::path::{Path, PathBuf};

use monitorboard_domain::com_extensao_csv;

/// Porta: pedir um destino ao sistema e escrever nele.
pub trait SalvarArquivo {
    /// Abre o "salvar como" e devolve o caminho escolhido, ou `None` se a pessoa
    /// cancelar — cancelar não é erro.
    fn escolher_destino(&self, nome_sugerido: &str) -> Result<Option<PathBuf>, String>;

    /// Grava o conteúdo no destino já escolhido.
    fn escrever(&self, destino: &Path, conteudo: &str) -> Result<(), String>;
}

/// Salva o CSV exportado pela tela: escolhe o destino, garante a extensão e
/// grava. Devolve o caminho gravado, ou `None` quando a pessoa cancela.
pub fn salvar_csv(
    porta: &impl SalvarArquivo,
    nome: &str,
    conteudo: &str,
) -> Result<Option<String>, String> {
    let Some(escolhido) = porta.escolher_destino(nome)? else {
        return Ok(None);
    };
    let destino = com_extensao_csv(escolhido);
    porta.escrever(&destino, conteudo)?;
    Ok(Some(destino.display().to_string()))
}

#[cfg(test)]
mod testes {
    use super::*;
    use std::cell::RefCell;

    /// Porta de mentira: guarda o que o caso de uso pediu, sem tocar no disco.
    struct PortaFalsa {
        escolhido: Option<PathBuf>,
        gravado: RefCell<Option<(PathBuf, String)>>,
    }

    impl SalvarArquivo for PortaFalsa {
        fn escolher_destino(&self, _nome: &str) -> Result<Option<PathBuf>, String> {
            Ok(self.escolhido.clone())
        }

        fn escrever(&self, destino: &Path, conteudo: &str) -> Result<(), String> {
            *self.gravado.borrow_mut() = Some((destino.to_path_buf(), conteudo.to_string()));
            Ok(())
        }
    }

    #[test]
    fn grava_no_destino_com_csv() {
        let porta = PortaFalsa {
            escolhido: Some(PathBuf::from("/tmp/tarefas")),
            gravado: RefCell::new(None),
        };
        let caminho = salvar_csv(&porta, "tarefas.csv", "a,b\n1,2").unwrap();
        assert_eq!(caminho.as_deref(), Some("/tmp/tarefas.csv"));
        let gravado = porta.gravado.borrow();
        assert_eq!(
            gravado.as_ref().unwrap().0,
            PathBuf::from("/tmp/tarefas.csv")
        );
        assert_eq!(gravado.as_ref().unwrap().1, "a,b\n1,2");
    }

    #[test]
    fn cancelar_nao_grava_e_nao_e_erro() {
        let porta = PortaFalsa {
            escolhido: None,
            gravado: RefCell::new(None),
        };
        assert_eq!(salvar_csv(&porta, "tarefas.csv", "a,b").unwrap(), None);
        assert!(porta.gravado.borrow().is_none());
    }
}
