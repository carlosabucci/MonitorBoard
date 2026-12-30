//! A configuração do balde, lida do ambiente.

/// Falha ao ler a configuração.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ObjectStoreError {
    /// Falta uma variável obrigatória quando as outras existem.
    #[error("configuracao do balde incompleta: falta {0}")]
    Missing(&'static str),
    /// A região ou o endpoint vieram vazios.
    #[error("configuracao do balde invalida: {0}")]
    Invalid(&'static str),
}

/// O balde: onde ele atende, em que região, com que credencial e qual bucket.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ObjectStore {
    endpoint: String,
    region: String,
    bucket: String,
    access_key: String,
    secret_key: String,
}

impl ObjectStore {
    /// Lê a configuração do ambiente.
    ///
    /// Sem `S3_BUCKET` o módulo de anexo não sobe (`None`): é assim que uma
    /// instalação sem balde continua de pé. Com o bucket definido, as outras
    /// variáveis passam a ser obrigatórias — meio configurado é erro de subida, e
    /// não um módulo que falha na primeira requisição.
    ///
    /// # Errors
    ///
    /// Returns [`ObjectStoreError::Missing`] quando o bucket existe e falta uma das
    /// outras variáveis, e [`ObjectStoreError::Invalid`] quando a região ou o
    /// endpoint vêm vazios.
    pub fn from_env<F>(mut ler: F) -> Result<Option<Self>, ObjectStoreError>
    where
        F: FnMut(&str) -> Option<String>,
    {
        let Some(bucket) = ler("S3_BUCKET").filter(|valor| !valor.trim().is_empty()) else {
            return Ok(None);
        };

        let mut exigir = |nome: &'static str| -> Result<String, ObjectStoreError> {
            ler(nome)
                .map(|valor| valor.trim().to_owned())
                .filter(|valor| !valor.is_empty())
                .ok_or(ObjectStoreError::Missing(nome))
        };

        let region = exigir("AWS_REGION")?;
        let access_key = exigir("AWS_ACCESS_KEY_ID")?;
        let secret_key = exigir("AWS_SECRET_ACCESS_KEY")?;
        // Em produção a variável não existe e o endpoint é o da AWS, montado a
        // partir da região. Em desenvolvimento ela aponta para o MiniStack.
        let endpoint = ler("AWS_ENDPOINT_URL")
            .map(|valor| valor.trim().to_owned())
            .filter(|valor| !valor.is_empty())
            .unwrap_or_else(|| format!("https://s3.{region}.amazonaws.com"));

        Ok(Some(Self {
            endpoint,
            region,
            bucket: bucket.trim().to_owned(),
            access_key,
            secret_key,
        }))
    }

    /// O endpoint, sem barra no fim.
    #[must_use]
    pub fn endpoint(&self) -> &str {
        self.endpoint.trim_end_matches('/')
    }

    /// A região da assinatura.
    #[must_use]
    pub fn region(&self) -> &str {
        &self.region
    }

    /// O bucket.
    #[must_use]
    pub fn bucket(&self) -> &str {
        &self.bucket
    }

    /// A chave de acesso.
    #[must_use]
    pub fn access_key(&self) -> &str {
        &self.access_key
    }

    /// O segredo.
    #[must_use]
    pub fn secret_key(&self) -> &str {
        &self.secret_key
    }

    /// Se o endpoint é o emulador local (path-style, e não virtual-host).
    #[must_use]
    pub fn path_style(&self) -> bool {
        !self.endpoint.contains("amazonaws.com")
    }
}
