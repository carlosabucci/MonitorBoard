//! A conferência do que subiu: o tamanho e os primeiros bytes.
//!
//! O cliente declara tipo e tamanho ao pedir a URL, mas quem declara não é prova:
//! o `complete` lê o objeto no balde e confere os dois. O tipo sai dos primeiros
//! bytes (magic number), nunca do `Content-Type` que o cliente mandou.

/// Quantos bytes bastam para reconhecer o tipo.
pub const PRIMEIROS: usize = 16;

/// O que o balde respondeu sobre o objeto.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Probe {
    /// Tamanho real, em bytes.
    pub byte_size: i64,
    /// Os primeiros bytes, até [`PRIMEIROS`].
    pub primeiros: Vec<u8>,
}

/// Falha ao ler o objeto.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ProbeError {
    /// O objeto não está lá (upload não aconteceu, ou a URL expirou).
    #[error("objeto não encontrado no balde")]
    NotFound,
    /// O balde respondeu erro.
    #[error("balde respondeu {0}")]
    Status(u16),
    /// A requisição não chegou.
    #[error("falha ao falar com o balde: {0}")]
    Transport(String),
}

/// Lê tamanho e primeiros bytes do objeto, por uma URL assinada de leitura.
///
/// É chamada de dentro de um `spawn_blocking`: o cliente HTTP daqui é síncrono de
/// propósito, para não trazer um runtime inteiro só por causa de uma leitura de
/// dezesseis bytes.
///
/// # Errors
///
/// Returns [`ProbeError`] quando o objeto não existe, o balde recusa ou a
/// requisição não chega.
pub fn probe(url: &str) -> Result<Probe, ProbeError> {
    use std::io::Read as _;

    let cabecalho = ureq::head(url).call().map_err(|erro| traduzir(&erro))?;
    let byte_size = cabecalho
        .header("content-length")
        .and_then(|valor| valor.parse::<i64>().ok())
        .ok_or(ProbeError::Transport("sem content-length".to_owned()))?;

    let resposta = ureq::get(url)
        .set("Range", &format!("bytes=0-{}", PRIMEIROS - 1))
        .call()
        .map_err(|erro| traduzir(&erro))?;

    let mut primeiros = Vec::with_capacity(PRIMEIROS);
    let mut leitor = resposta.into_reader();
    let mut buffer = [0_u8; PRIMEIROS];

    let lidos = leitor
        .read(&mut buffer)
        .map_err(|erro| ProbeError::Transport(erro.to_string()))?;
    primeiros.extend_from_slice(&buffer[..lidos]);

    Ok(Probe {
        byte_size,
        primeiros,
    })
}

fn traduzir(erro: &ureq::Error) -> ProbeError {
    match erro {
        ureq::Error::Status(404, _resposta) => ProbeError::NotFound,
        ureq::Error::Status(codigo, _resposta) => ProbeError::Status(*codigo),
        ureq::Error::Transport(transporte) => ProbeError::Transport(transporte.to_string()),
    }
}

/// O tipo real do arquivo pelos primeiros bytes, quando é um dos aceitos.
#[must_use]
pub fn tipo_real(primeiros: &[u8]) -> Option<&'static str> {
    if primeiros.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("image/jpeg");
    }
    if primeiros.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("image/png");
    }
    if primeiros.len() >= 12 && &primeiros[0..4] == b"RIFF" && &primeiros[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    if primeiros.starts_with(b"%PDF-") {
        return Some("application/pdf");
    }

    None
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::tipo_real;

    #[test]
    fn the_first_bytes_tell_the_type() {
        assert_eq!(tipo_real(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("image/jpeg"));
        assert_eq!(
            tipo_real(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0x00]),
            Some("image/png")
        );
        assert_eq!(
            tipo_real(b"RIFF\x24\x00\x00\x00WEBPVP8 "),
            Some("image/webp")
        );
        assert_eq!(tipo_real(b"%PDF-1.7"), Some("application/pdf"));
    }

    #[test]
    fn anything_else_is_not_a_type_we_take() {
        assert_eq!(tipo_real(b"GIF89a"), None);
        assert_eq!(tipo_real(b"<!DOCTYPE html>"), None);
        assert_eq!(tipo_real(&[]), None);
    }
}
