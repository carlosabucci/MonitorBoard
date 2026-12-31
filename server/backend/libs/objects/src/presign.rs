//! A URL assinada (`SigV4`), só com o que o anexo precisa.
//!
//! O cliente sobe o arquivo direto no balde com um `PUT` e depois lê com um `GET`,
//! os dois assinados na query string: nada de cabeçalho de assinatura, porque quem
//! monta a requisição é o navegador do app. O corpo não entra na conta
//! (`UNSIGNED-PAYLOAD`), que é o que permite assinar antes de o arquivo existir.

use sha2::{Digest, Sha256};
use time::OffsetDateTime;

use crate::config::ObjectStore;

/// Por quanto tempo a URL de upload vale, em segundos.
pub const VALIDADE_UPLOAD: u64 = 600;

/// Por quanto tempo a URL de leitura vale, em segundos.
pub const VALIDADE_LEITURA: u64 = 60;

/// Método que a URL assinada autoriza.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Metodo {
    /// Subir o arquivo.
    Put,
    /// Baixar o arquivo.
    Get,
}

impl Metodo {
    /// O verbo HTTP.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Put => "PUT",
            Self::Get => "GET",
        }
    }
}

/// Assina uma URL para a chave, válida por `expira_em` segundos.
///
/// # Panics
///
/// Não entra em pânico: o `expect` de data é sobre um valor construído aqui.
#[must_use]
pub fn presign(
    store: &ObjectStore,
    metodo: Metodo,
    chave: &str,
    expira_em: u64,
    extras: &[(&str, &str)],
    agora: OffsetDateTime,
) -> String {
    let instante = agora.to_offset(time::UtcOffset::UTC);
    let data = format!(
        "{:04}{:02}{:02}",
        instante.year(),
        u8::from(instante.month()),
        instante.day()
    );
    let hora = format!(
        "{:02}{:02}{:02}",
        instante.hour(),
        instante.minute(),
        instante.second()
    );
    let carimbo = format!("{data}T{hora}Z");

    let (host, caminho) = caminho_e_host(store, chave);
    let escopo = format!("{data}/{}/s3/aws4_request", store.region());
    let credencial = format!("{}/{escopo}", store.access_key());

    let mut parametros = vec![
        ("X-Amz-Algorithm", "AWS4-HMAC-SHA256".to_owned()),
        ("X-Amz-Credential", credencial),
        ("X-Amz-Date", carimbo.clone()),
        ("X-Amz-Expires", expira_em.to_string()),
        ("X-Amz-SignedHeaders", "host".to_owned()),
    ];
    for (nome, valor) in extras {
        parametros.push((nome, (*valor).to_owned()));
    }

    parametros.sort_by(|a, b| a.0.cmp(b.0));

    let query = parametros
        .iter()
        .map(|(nome, valor)| format!("{}={}", uri_encode(nome, true), uri_encode(valor, false)))
        .collect::<Vec<_>>()
        .join("&");

    let requisicao_canonica = format!(
        "{}\n{}\n{}\nhost:{}\n\nhost\nUNSIGNED-PAYLOAD",
        metodo.as_str(),
        caminho,
        query,
        host
    );

    let para_assinar = format!(
        "AWS4-HMAC-SHA256\n{carimbo}\n{escopo}\n{}",
        hex(&Sha256::digest(requisicao_canonica.as_bytes()))
    );

    let assinatura = assinar(store.secret_key(), &data, store.region(), &para_assinar);

    let esquema = if store.endpoint().starts_with("http://") {
        "http"
    } else {
        "https"
    };

    format!("{esquema}://{host}{caminho}?{query}&X-Amz-Signature={assinatura}")
}

/// A assinatura do `SigV4`: quatro HMACs encadeados.
fn assinar(segredo: &str, data: &str, regiao: &str, para_assinar: &str) -> String {
    let chave_data = hmac_sha256(format!("AWS4{segredo}").as_bytes(), data.as_bytes());
    let chave_regiao = hmac_sha256(&chave_data, regiao.as_bytes());
    let chave_servico = hmac_sha256(&chave_regiao, b"s3");
    let chave_assinatura = hmac_sha256(&chave_servico, b"aws4_request");

    hex(&hmac_sha256(&chave_assinatura, para_assinar.as_bytes()))
}

/// HMAC-SHA256 (RFC 2104) sobre o SHA-256.
fn hmac_sha256(chave: &[u8], mensagem: &[u8]) -> [u8; 32] {
    const BLOCO: usize = 64;

    let chave = if chave.len() > BLOCO {
        Sha256::digest(chave).to_vec()
    } else {
        chave.to_vec()
    };

    let mut preenchida = [0_u8; BLOCO];
    preenchida[..chave.len()].copy_from_slice(&chave);

    let mut interna = Vec::with_capacity(BLOCO + mensagem.len());
    let mut externa = Vec::with_capacity(BLOCO + 32);

    for byte in preenchida {
        interna.push(byte ^ 0x36);
        externa.push(byte ^ 0x5c);
    }
    interna.extend_from_slice(mensagem);
    externa.extend_from_slice(&Sha256::digest(&interna));

    Sha256::digest(&externa).into()
}

/// O host do cabeçalho `Host` e o caminho canônico da requisição.
fn caminho_e_host(store: &ObjectStore, chave: &str) -> (String, String) {
    let sem_esquema = store
        .endpoint()
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .trim_end_matches('/');

    if store.path_style() {
        (
            sem_esquema.to_owned(),
            format!("/{}/{}", store.bucket(), uri_encode(chave, true)),
        )
    } else {
        (
            format!("{}.{}", store.bucket(), sem_esquema),
            format!("/{}", uri_encode(chave, true)),
        )
    }
}

/// Percent-encoding do `SigV4`: tudo fora do conjunto seguro vira `%XX`.
fn uri_encode(valor: &str, barra_e_segura: bool) -> String {
    let mut saida = String::with_capacity(valor.len());

    for byte in valor.bytes() {
        let seguro = byte.is_ascii_alphanumeric()
            || matches!(byte, b'-' | b'.' | b'_' | b'~')
            || (barra_e_segura && byte == b'/');

        if seguro {
            saida.push(char::from(byte));
        } else {
            use std::fmt::Write as _;
            let _ = write!(saida, "%{byte:02X}");
        }
    }

    saida
}

/// Hexadecimal minúsculo, como o `SigV4` escreve.
fn hex(bytes: &[u8]) -> String {
    let mut saida = String::with_capacity(bytes.len() * 2);

    for byte in bytes {
        use std::fmt::Write as _;
        let _ = write!(saida, "{byte:02x}");
    }

    saida
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use time::macros::datetime;

    use super::{Metodo, hex, hmac_sha256, presign, uri_encode};
    use crate::config::ObjectStore;

    fn emulador() -> ObjectStore {
        ObjectStore::from_env(|nome| match nome {
            "S3_BUCKET" => Some("monitorboard-dev".to_owned()),
            "AWS_REGION" => Some("us-east-1".to_owned()),
            "AWS_ENDPOINT_URL" => Some("http://localhost:4566".to_owned()),
            "AWS_ACCESS_KEY_ID" | "AWS_SECRET_ACCESS_KEY" => Some("teste".to_owned()),
            _outro => None,
        })
        .unwrap()
        .unwrap()
    }

    #[test]
    fn hmac_matches_rfc_4231() {
        // RFC 4231, caso 2: chave "Jefe" e a mensagem clássica.
        assert_eq!(
            hex(&hmac_sha256(b"Jefe", b"what do ya want for nothing?")),
            "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
        );
    }

    #[test]
    fn the_key_is_encoded_the_way_sigv4_encodes() {
        assert_eq!(
            uri_encode("recibo/2026/12/a b.pdf", true),
            "recibo/2026/12/a%20b.pdf"
        );
        assert_eq!(uri_encode("AWS4-HMAC-SHA256", true), "AWS4-HMAC-SHA256");
    }

    #[test]
    fn the_url_carries_the_signature_and_the_expiry() {
        let url = presign(
            &emulador(),
            Metodo::Put,
            "recibo/2026/12/pedaco",
            super::VALIDADE_UPLOAD,
            &[],
            datetime!(2026-12-30 15:00:00 UTC),
        );

        assert!(
            url.starts_with(
                "http://localhost:4566/monitorboard-dev/recibo/2026/12/pedaco?X-Amz-Algorithm=AWS4-HMAC-SHA256"
            ),
            "url: {url}"
        );
        assert!(url.contains("X-Amz-Credential=teste%2F20261230%2Fus-east-1%2Fs3%2Faws4_request"));
        assert!(url.contains("X-Amz-Expires=600"));
        assert!(url.contains("X-Amz-SignedHeaders=host"));
        assert!(url.contains("&X-Amz-Signature="));
    }

    #[test]
    fn the_signature_matches_an_independent_implementation() {
        // O mesmo caso calculado à mão com `hmac` e `hashlib` do Python: duas
        // implementações independentes do SigV4 concordando na URL inteira é a prova
        // de que a conta está certa, e é o que permite não depender de SDK.
        let url = presign(
            &emulador(),
            Metodo::Put,
            "recibo/2026/12/pedaco",
            600,
            &[],
            datetime!(2026-12-30 15:00:00 UTC),
        );

        assert_eq!(
            url,
            "http://localhost:4566/monitorboard-dev/recibo/2026/12/pedaco?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=teste%2F20261230%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261230T150000Z&X-Amz-Expires=600&X-Amz-SignedHeaders=host&X-Amz-Signature=11278c23e1961989a0068dd98caa22f80a1cc2a1fb444e1a3467c96939fa2334"
        );
    }

    #[test]
    fn the_same_input_always_signs_the_same() {
        let um = presign(
            &emulador(),
            Metodo::Get,
            "documento/2026/12/x",
            60,
            &[],
            datetime!(2026-12-30 15:00:00 UTC),
        );
        let outro = presign(
            &emulador(),
            Metodo::Get,
            "documento/2026/12/x",
            60,
            &[],
            datetime!(2026-12-30 15:00:00 UTC),
        );

        assert_eq!(um, outro);
    }

    #[test]
    fn a_missing_bucket_turns_the_module_off() {
        assert_eq!(ObjectStore::from_env(|_nome| None).unwrap(), None);
        assert!(
            ObjectStore::from_env(|nome| {
                if nome == "S3_BUCKET" {
                    Some("b".to_owned())
                } else {
                    None
                }
            })
            .is_err()
        );
    }
}
