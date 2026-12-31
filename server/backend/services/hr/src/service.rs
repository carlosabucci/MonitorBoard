//! RH: notas, vagas, pulse e kudos.

use std::collections::HashMap;
use std::sync::Arc;

use monitorboard_domain::{
    CategoriaDeKudo, HiringRole, HiringRoleChange, HiringStage, HrAudit, HrNote, HrNoteView,
    HrPerson, HrRepository, HrStoreError, KudoDoMes, Kudos, NewHiringRole, NewHrNote, PulseSurvey,
};
use serde_json::{Map, Value};
use time::{Date, OffsetDateTime};

use crate::dto::{
    AgregadosResponse, CategoriaDoMesResponse, KudosViewResponse, PulseResponse, SurveyResponse,
    TopResponse,
};

/// Maior mensagem de kudo aceita.
pub const MAX_MENSAGEM_KUDO: usize = 500;

/// Maior título aceito.
pub const MAX_TITLE: usize = 300;

/// Quantos kudos a tela mostra.
pub const RECENT_KUDOS: i64 = 10;

/// Quantas pessoas entram no topo de reconhecimento.
pub const TOP: usize = 5;

/// Etapa padrão da vaga.
pub const DEFAULT_STAGE: HiringStage = HiringStage::Screening;

/// Urgência padrão.
pub const DEFAULT_URGENCY: &str = "Normal";

/// Cor padrão da urgência.
pub const DEFAULT_URGENCY_COLOR: &str = "var(--blue)";

/// Maior anúncio aceito, em caracteres.
pub const MAX_LINK: usize = 2000;

/// Maior região aceita: é a unidade federativa do contrato.
pub const MAX_REGIAO: usize = 60;

/// Maior cidade aceita.
pub const MAX_CIDADE: usize = 120;

/// Maior tipo de contrato aceito.
pub const MAX_TIPO_CONTRATO: usize = 20;

/// Quantos requisitos a vaga aceita.
pub const MAX_REQUISITOS: usize = 12;

/// Maior requisito aceito.
pub const MAX_REQUISITO: usize = 80;

/// Contratos que cada país aceita (#952).
///
/// Lista fechada e explícita, igual à do `vaga.schema.ts`: contrato é política de
/// cada país, e "qualquer texto" no banco acaba com `CLT`, `clt ` e `Clt` na mesma
/// coluna. País fora desta lista é recusado.
pub const CONTRATOS_POR_PAIS: &[(&str, &[&str])] = &[
    ("BR", &["clt", "pj", "estagio", "temporario"]),
    ("US", &["w2", "1099", "c2c", "estagio"]),
];

/// Períodos de remuneração aceitos.
pub const PERIODOS_DE_REMUNERACAO: &[&str] = &["hora", "dia", "mes", "ano"];

/// Como o trabalho acontece.
pub const MODELOS_DE_TRABALHO: &[&str] = &["remoto", "hibrido", "presencial"];

/// Senioridades, no vocabulário da empresa.
pub const SENIORIDADES: &[&str] = &["estagio", "junior", "pleno", "senior", "especialista"];

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum HrError {
    /// Registro que não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// Quem chamou não é o autor.
    #[error("{0}")]
    Forbidden(&'static str),
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<HrStoreError> for HrError {
    fn from(error: HrStoreError) -> Self {
        match error {
            HrStoreError::NotFound => Self::NotFound("Nota não encontrada"),
            HrStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct HrService {
    hr: Arc<dyn HrRepository>,
}

impl HrService {
    /// Junta o repositório de RH.
    #[must_use]
    pub fn new(hr: Arc<dyn HrRepository>) -> Self {
        Self { hr }
    }

    /// As notas, todas ou de uma pessoa.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Store`] when the database does not answer.
    pub async fn notes(&self, subject_id: Option<&str>) -> Result<Vec<HrNoteView>, HrError> {
        Ok(self.hr.notes(subject_id).await?)
    }

    /// Cria a nota, depois de conferir que a pessoa existe.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::NotFound`] for an unknown subject and
    /// [`HrError::Invalid`] for a field out of the schema.
    pub async fn create_note(
        &self,
        corpo: &Value,
        author_id: &str,
        now: OffsetDateTime,
    ) -> Result<HrNote, HrError> {
        let nova = new_note(corpo, author_id)?;

        if !self.hr.user_exists(&nova.subject_id).await? {
            return Err(HrError::NotFound("Usuário não encontrado"));
        }

        Ok(self.hr.create_note(nova, now).await?)
    }

    /// Apaga a nota, só se quem chamou é o autor.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::NotFound`] for a gone note and [`HrError::Forbidden`] when
    /// the caller is not the author.
    pub async fn delete_note(&self, id: &str, requester: &str) -> Result<String, HrError> {
        let nota = self
            .hr
            .find_note(id)
            .await?
            .ok_or(HrError::NotFound("Nota não encontrada"))?;

        if nota.author_id != requester {
            return Err(HrError::Forbidden("Apenas o autor pode remover"));
        }

        // A remoção de nota de RH deixa rastro: quem apagou, de quem era e qual
        // era o título (#158 §7). O corpo da nota não vai para a auditoria. O
        // `AuditLog` é a tabela que o Nest já usa para isso, e a gravação é na
        // mesma transação do delete — uma sem a outra não pode acontecer.
        self.hr
            .delete_note(
                id,
                HrAudit {
                    actor_id: requester.to_owned(),
                    action: "hr_note_delete",
                    note_id: id.to_owned(),
                    old_value: Some(serde_json::json!({
                        "subjectId": nota.subject_id,
                        "title": nota.title,
                    })),
                },
            )
            .await?;

        Ok("Nota removida".to_owned())
    }

    /// As vagas.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Store`] when the database does not answer.
    pub async fn hiring(&self) -> Result<Vec<HiringRole>, HrError> {
        Ok(self.hr.hiring().await?)
    }

    /// Cria a vaga.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Invalid`] for a field out of the schema and
    /// [`HrError::Store`] for the database.
    pub async fn create_hiring(
        &self,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<HiringRole, HrError> {
        let nova = new_hiring(corpo)?;

        Ok(self.hr.create_hiring(nova, now).await?)
    }

    /// Edita a vaga.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::NotFound`] for a gone role and [`HrError::Invalid`] for a
    /// field out of the schema.
    pub async fn update_hiring(
        &self,
        id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<HiringRole, HrError> {
        let change = hiring_change(corpo)?;

        self.hr
            .update_hiring(id, change, now)
            .await
            .map_err(|erro| match erro {
                HrStoreError::NotFound => HrError::NotFound("Vaga não encontrada"),
                outro @ HrStoreError::Unavailable(_) => HrError::from(outro),
            })
    }

    /// O pulse: pesquisa mais recente, últimos kudos e os agregados.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Store`] when the database does not answer.
    pub async fn pulse(&self) -> Result<PulseResponse, HrError> {
        // As quatro consultas são independentes: vão juntas, como o `Promise.all` do Nest.
        // O ranking depende do resultado das quatro, então ele fica depois.
        let inicio_mes = inicio_do_mes(OffsetDateTime::now_utc());
        let (survey, kudos, do_mes, pessoas_total) = tokio::try_join!(
            self.hr.latest_survey(),
            self.hr.latest_kudos(RECENT_KUDOS),
            self.hr.kudos_since(inicio_mes),
            self.hr.active_user_count(),
        )?;

        Ok(PulseResponse {
            survey: survey.as_ref().map(SurveyResponse::from),
            kudos: kudos.iter().map(KudosViewResponse::from).collect(),
            agregados: agregados(&do_mes, pessoas_total, survey.as_ref(), &*self.hr).await?,
        })
    }

    /// Dá kudos a alguém.
    ///
    /// # Errors
    ///
    /// Returns [`HrError::Invalid`] when the body has no recipient or message and
    /// [`HrError::Store`] for the database.
    pub async fn kudos(
        &self,
        giver_id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Kudos, HrError> {
        let objeto = corpo
            .as_object()
            .ok_or(HrError::Invalid("Corpo invalido"))?;

        let to_id = objeto
            .get("toId")
            .and_then(Value::as_str)
            .ok_or(HrError::Invalid("Destinatario obrigatorio"))?;
        let message = objeto
            .get("message")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|texto| !texto.is_empty())
            .ok_or(HrError::Invalid("Mensagem obrigatoria"))?;

        if message.chars().count() > MAX_MENSAGEM_KUDO {
            return Err(HrError::Invalid("Mensagem acima de 500 caracteres"));
        }

        // Categoria é opcional: quem dá kudo pelo app hoje não escolhe uma, e exigir
        // seria inventar dado em nome de quem escreveu. Fora da lista é 400.
        let categoria = match objeto.get("categoria").filter(|valor| !valor.is_null()) {
            Some(valor) => Some(
                valor
                    .as_str()
                    .and_then(CategoriaDeKudo::from_db)
                    .ok_or(HrError::Invalid("categoria fora da lista"))?,
            ),
            None => None,
        };

        Ok(self
            .hr
            .create_kudos(giver_id, to_id, message, categoria, now)
            .await?)
    }
}

/// Os agregados do pulse, com o topo de quem mais recebeu kudo no mês.
async fn agregados(
    do_mes: &[KudoDoMes],
    pessoas_total: i64,
    survey: Option<&PulseSurvey>,
    hr: &dyn HrRepository,
) -> Result<AgregadosResponse, HrError> {
    let mut ordem: Vec<String> = Vec::new();
    let mut contagem: HashMap<String, i64> = HashMap::new();

    for kudo in do_mes {
        if !contagem.contains_key(&kudo.to_id) {
            ordem.push(kudo.to_id.clone());
        }

        *contagem.entry(kudo.to_id.clone()).or_insert(0) += 1;
    }

    let mut ranking: Vec<(String, i64)> = ordem
        .into_iter()
        .map(|id| {
            let total = contagem.get(&id).copied().unwrap_or(0);

            (id, total)
        })
        .collect();

    // O `sort` do JS é estável: empate mantém quem recebeu primeiro.
    ranking.sort_by_key(|(_, total)| std::cmp::Reverse(*total));
    ranking.truncate(TOP);

    let ids: Vec<String> = ranking.iter().map(|(id, _)| id.clone()).collect();
    let pessoas = hr.people_by_ids(&ids).await?;

    let top_reconhecidos = ranking
        .into_iter()
        .map(|(id, total)| {
            let pessoa: Option<&HrPerson> = pessoas.iter().find(|pessoa| pessoa.id == id);

            TopResponse {
                id,
                nome: pessoa.map_or_else(|| "—".to_owned(), |pessoa| pessoa.name.clone()),
                iniciais: pessoa.map_or_else(String::new, |pessoa| pessoa.initials.clone()),
                kudos: total,
            }
        })
        .collect();

    Ok(AgregadosResponse {
        total_mes: i64::try_from(do_mes.len()).unwrap_or(0),
        pessoas_reconhecidas: i64::try_from(contagem.len()).unwrap_or(0),
        pessoas_total,
        top_reconhecidos,
        // A saúde do time é a satisfação da última pesquisa, mas ela só sai com
        // respondentes suficientes: abaixo do mínimo o número identifica quem
        // respondeu (#158 §7).
        saude: survey
            .filter(|pesquisa| pesquisa.publica())
            .map(|pesquisa| pesquisa.satisfaction),
        categorias_mes: categorias_do_mes(do_mes),
        reacoes_enviadas: None,
    })
}

/// Quantos kudos do mês em cada categoria.
///
/// Kudo sem categoria não entra em categoria nenhuma — nada de "outros" inventado.
/// A ordem é do maior para o menor, com o nome como desempate: sem desempate a
/// ordem mudaria entre duas requisições e a tabela da tela dançaria.
fn categorias_do_mes(do_mes: &[KudoDoMes]) -> Vec<CategoriaDoMesResponse> {
    let mut contagem: HashMap<CategoriaDeKudo, i64> = HashMap::new();

    for kudo in do_mes {
        if let Some(categoria) = kudo.categoria {
            *contagem.entry(categoria).or_insert(0) += 1;
        }
    }

    let mut lista: Vec<CategoriaDoMesResponse> = contagem
        .into_iter()
        .map(|(categoria, kudos)| CategoriaDoMesResponse {
            categoria: categoria.as_str(),
            kudos,
        })
        .collect();

    lista.sort_by(|a, b| {
        b.kudos
            .cmp(&a.kudos)
            .then_with(|| a.categoria.cmp(b.categoria))
    });

    lista
}

/// A meia-noite UTC do primeiro dia do mês, como o `new Date(ano, mês, 1)` do Nest.
#[must_use]
pub fn inicio_do_mes(agora: OffsetDateTime) -> OffsetDateTime {
    let primeiro = Date::from_calendar_date(agora.year(), agora.month(), 1)
        .unwrap_or_else(|_erro| agora.date());

    primeiro.midnight().assume_utc()
}

/// Traduz o corpo da nota no comando do domínio, com a regra do `HrNoteSchema`.
///
/// # Errors
///
/// Returns [`HrError::Invalid`] with the message of the rule that failed.
pub fn new_note(corpo: &Value, author_id: &str) -> Result<NewHrNote, HrError> {
    let objeto = corpo
        .as_object()
        .ok_or(HrError::Invalid("Corpo invalido"))?;

    let subject_id = objeto
        .get("subjectId")
        .and_then(Value::as_str)
        .ok_or(HrError::Invalid("Pessoa da nota obrigatoria"))?;
    if !monitorboard_domain::uuid_like(subject_id) {
        return Err(HrError::Invalid("Pessoa da nota invalida"));
    }

    let title = objeto
        .get("title")
        .and_then(Value::as_str)
        .ok_or(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"))?;
    if title.is_empty() || title.chars().count() > MAX_TITLE {
        return Err(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
    }

    let body = objeto
        .get("body")
        .and_then(Value::as_str)
        .filter(|texto| !texto.is_empty())
        .ok_or(HrError::Invalid("Texto da nota obrigatorio"))?;

    let private = objeto
        .get("private")
        .and_then(Value::as_bool)
        .unwrap_or(true);

    Ok(NewHrNote {
        subject_id: subject_id.to_owned(),
        title: title.to_owned(),
        body: body.to_owned(),
        private,
        author_id: author_id.to_owned(),
    })
}

/// Traduz o corpo da vaga no comando do domínio, com a regra do `HiringRoleSchema`.
///
/// # Errors
///
/// Returns [`HrError::Invalid`] with the message of the rule that failed.
pub fn new_hiring(corpo: &Value) -> Result<NewHiringRole, HrError> {
    let objeto = corpo
        .as_object()
        .ok_or(HrError::Invalid("Corpo invalido"))?;

    let title = objeto
        .get("title")
        .and_then(Value::as_str)
        .ok_or(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"))?;
    if title.is_empty() || title.chars().count() > MAX_TITLE {
        return Err(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
    }

    let dept = objeto
        .get("dept")
        .and_then(Value::as_str)
        .filter(|texto| !texto.is_empty())
        .ok_or(HrError::Invalid("Departamento obrigatorio"))?;

    let stage = etapa(objeto)?.unwrap_or(DEFAULT_STAGE);
    let candidates = candidatos(objeto)?.unwrap_or(0);

    let campos = campos_da_vaga(objeto)?;

    // País e contrato são obrigatórios no cadastro desde a #972: sem país a vaga não
    // tem lista de contratos, e sem contrato a tela mostra "—" numa coluna que o
    // recrutador usa para filtrar. Na edição continuam opcionais, porque o PATCH é
    // parcial e manda só o que mudou.
    let pais = campos
        .pais
        .clone()
        .ok_or(HrError::Invalid("informe o país da vaga"))?;
    let tipo_contrato = campos
        .tipo_contrato
        .clone()
        .ok_or(HrError::Invalid("informe o tipo de contrato"))?;

    Ok(NewHiringRole {
        title: title.to_owned(),
        dept: dept.to_owned(),
        stage,
        candidates,
        deadline: prazo(objeto)?,
        urgency: texto(objeto, "urgency").unwrap_or_else(|| DEFAULT_URGENCY.to_owned()),
        urgency_color: texto(objeto, "urgencyColor")
            .unwrap_or_else(|| DEFAULT_URGENCY_COLOR.to_owned()),
        open: objeto.get("open").and_then(Value::as_bool).unwrap_or(true),
        link_vaga: campos.link_vaga,
        pais: Some(pais),
        regiao: campos.regiao,
        tipo_contrato: Some(tipo_contrato),
        modelo_trabalho: campos.modelo_trabalho,
        cidade: campos.cidade,
        senioridade: campos.senioridade,
        requisitos: campos.requisitos.unwrap_or_default(),
        remuneracao_min: campos.remuneracao_min,
        remuneracao_max: campos.remuneracao_max,
        moeda: campos.moeda,
        periodo_remuneracao: campos.periodo_remuneracao,
    })
}

/// Traduz o corpo da edição da vaga, com a regra do `HiringRoleSchema.partial()`.
///
/// # Errors
///
/// Returns [`HrError::Invalid`] with the message of the rule that failed.
pub fn hiring_change(corpo: &Value) -> Result<HiringRoleChange, HrError> {
    let objeto = corpo
        .as_object()
        .ok_or(HrError::Invalid("Corpo invalido"))?;

    let mut change = HiringRoleChange::default();

    if let Some(title) = texto(objeto, "title") {
        if title.is_empty() || title.chars().count() > MAX_TITLE {
            return Err(HrError::Invalid("Titulo deve ter de 1 a 300 caracteres"));
        }

        change.title = Some(title);
    }

    change.dept = texto(objeto, "dept");
    change.stage = etapa(objeto)?;
    change.candidates = candidatos(objeto)?;
    change.urgency = texto(objeto, "urgency");
    change.urgency_color = texto(objeto, "urgencyColor");
    change.open = objeto.get("open").and_then(Value::as_bool);

    if objeto.get("deadline").is_some_and(|valor| !valor.is_null()) {
        change.deadline = prazo(objeto)?;
    }

    let campos = campos_da_vaga(objeto)?;
    change.link_vaga = campos.link_vaga;
    change.pais = campos.pais;
    change.regiao = campos.regiao;
    change.tipo_contrato = campos.tipo_contrato;
    change.modelo_trabalho = campos.modelo_trabalho;
    change.cidade = campos.cidade;
    change.senioridade = campos.senioridade;
    change.requisitos = campos.requisitos;
    change.remuneracao_min = campos.remuneracao_min;
    change.remuneracao_max = campos.remuneracao_max;
    change.moeda = campos.moeda;
    change.periodo_remuneracao = campos.periodo_remuneracao;

    Ok(change)
}

/// Um campo de texto opcional.
fn texto(objeto: &Map<String, Value>, chave: &str) -> Option<String> {
    objeto.get(chave).and_then(Value::as_str).map(str::to_owned)
}

/// A etapa, quando veio.
fn etapa(objeto: &Map<String, Value>) -> Result<Option<HiringStage>, HrError> {
    match objeto.get("stage").filter(|valor| !valor.is_null()) {
        Some(valor) => Ok(Some(
            HiringStage::from_db(valor.as_str().ok_or(HrError::Invalid("Etapa invalida"))?)
                .ok_or(HrError::Invalid("Etapa invalida"))?,
        )),
        None => Ok(None),
    }
}

/// Os candidatos, quando vieram.
fn candidatos(objeto: &Map<String, Value>) -> Result<Option<i32>, HrError> {
    let Some(valor) = objeto.get("candidates").filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let numero = valor
        .as_i64()
        .ok_or(HrError::Invalid("Candidatos invalidos"))?;

    if numero < 0 {
        return Err(HrError::Invalid("Candidatos invalidos"));
    }

    i32::try_from(numero)
        .map(Some)
        .map_err(|_erro| HrError::Invalid("Candidatos invalidos"))
}

/// O prazo, que o schema aceita como data e hora ISO.
fn prazo(objeto: &Map<String, Value>) -> Result<Option<OffsetDateTime>, HrError> {
    let Some(valor) = objeto.get("deadline").filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let texto = valor.as_str().ok_or(HrError::Invalid("Prazo invalido"))?;

    OffsetDateTime::parse(texto, &time::format_description::well_known::Rfc3339)
        .map(Some)
        .map_err(|_erro| HrError::Invalid("Prazo invalido"))
}

/// Os campos novos da vaga (#952), já validados como o `vaga.schema.ts` valida.
#[derive(Debug, Default, PartialEq, Eq)]
struct CamposDaVaga {
    link_vaga: Option<String>,
    pais: Option<String>,
    regiao: Option<String>,
    tipo_contrato: Option<String>,
    modelo_trabalho: Option<String>,
    cidade: Option<String>,
    senioridade: Option<String>,
    requisitos: Option<Vec<String>>,
    remuneracao_min: Option<i32>,
    remuneracao_max: Option<i32>,
    moeda: Option<String>,
    periodo_remuneracao: Option<String>,
}

/// Lê e confere os campos novos, campo a campo, e depois o conjunto.
///
/// Cadastro e edição passam por aqui: as regras são as mesmas nas duas pontas, e
/// na edição elas rodam sobre o que veio no corpo — formulário que manda o
/// registro inteiro é conferido inteiro.
fn campos_da_vaga(objeto: &Map<String, Value>) -> Result<CamposDaVaga, HrError> {
    let link_vaga = texto_aparado(objeto, "linkVaga", MAX_LINK)?;
    if let Some(link) = &link_vaga {
        let minusculo = link.to_lowercase();
        let esquema = minusculo.starts_with("http://") || minusculo.starts_with("https://");
        let depois = minusculo
            .split_once("://")
            .map(|(_esquema, resto)| resto)
            .unwrap_or_default();
        let hospedeiro = depois.split(['/', '?', '#']).next().unwrap_or_default();

        if !esquema || hospedeiro.is_empty() || link.chars().any(char::is_whitespace) {
            return Err(HrError::Invalid(
                "linkVaga precisa começar com http:// ou https://",
            ));
        }
    }

    let pais = match texto_aparado(objeto, "pais", 2)? {
        Some(valor) => {
            let codigo = valor.to_uppercase();
            if codigo.chars().count() != 2 {
                return Err(HrError::Invalid(
                    "pais usa o código de duas letras (BR, US)",
                ));
            }
            if !CONTRATOS_POR_PAIS
                .iter()
                .any(|(sigla, _contratos)| *sigla == codigo)
            {
                return Err(HrError::Invalid("pais sem lista de contratos definida"));
            }
            Some(codigo)
        }
        None => None,
    };

    let regiao = texto_aparado(objeto, "regiao", MAX_REGIAO)?;

    let tipo_contrato =
        texto_aparado(objeto, "tipoContrato", MAX_TIPO_CONTRATO)?.map(|valor| valor.to_lowercase());

    let modelo_trabalho = opcao_fechada(objeto, "modeloTrabalho", MODELOS_DE_TRABALHO)?;
    let cidade = texto_aparado(objeto, "cidade", MAX_CIDADE)?;
    let senioridade = opcao_fechada(objeto, "senioridade", SENIORIDADES)?;
    let requisitos = lista_de_requisitos(objeto)?;

    let remuneracao_min = valor_inteiro(objeto, "remuneracaoMin")?;
    let remuneracao_max = valor_inteiro(objeto, "remuneracaoMax")?;

    let moeda = match texto_aparado(objeto, "moeda", 3)? {
        Some(valor) => {
            let codigo = valor.to_uppercase();
            if codigo.chars().count() != 3 {
                return Err(HrError::Invalid(
                    "moeda usa o código de três letras (BRL, USD)",
                ));
            }
            Some(codigo)
        }
        None => None,
    };

    let periodo_remuneracao = opcao_fechada(objeto, "periodoRemuneracao", PERIODOS_DE_REMUNERACAO)?;

    let campos = CamposDaVaga {
        link_vaga,
        pais,
        regiao,
        tipo_contrato,
        modelo_trabalho,
        cidade,
        senioridade,
        requisitos,
        remuneracao_min,
        remuneracao_max,
        moeda,
        periodo_remuneracao,
    };

    aplicar_regras_da_vaga(&campos)?;

    Ok(campos)
}

/// As regras que só fazem sentido olhando o conjunto: contrato dentro do país,
/// faixa coerente, valor com moeda e período, endereço onde o trabalho é presencial.
fn aplicar_regras_da_vaga(campos: &CamposDaVaga) -> Result<(), HrError> {
    if campos.tipo_contrato.is_some() && campos.pais.is_none() {
        return Err(HrError::Invalid(
            "informe o país para validar o tipo de contrato",
        ));
    }

    if let (Some(contrato), Some(pais)) = (&campos.tipo_contrato, &campos.pais) {
        let aceitos = CONTRATOS_POR_PAIS
            .iter()
            .find(|(sigla, _contratos)| sigla == pais)
            .map(|(_sigla, contratos)| *contratos)
            .unwrap_or_default();

        if !aceitos.contains(&contrato.as_str()) {
            return Err(HrError::Invalid("tipo de contrato não existe para o país"));
        }
    }

    let tem_valor = campos.remuneracao_min.is_some() || campos.remuneracao_max.is_some();

    if tem_valor && campos.moeda.is_none() {
        return Err(HrError::Invalid("informe a moeda do valor"));
    }

    if tem_valor && campos.periodo_remuneracao.is_none() {
        return Err(HrError::Invalid(
            "informe o período do valor (hora, dia, mes ou ano)",
        ));
    }

    if campos.remuneracao_max.is_some() && campos.remuneracao_min.is_none() {
        return Err(HrError::Invalid(
            "informe o valor mínimo: o máximo sozinho não forma faixa",
        ));
    }

    if let (Some(minimo), Some(maximo)) = (campos.remuneracao_min, campos.remuneracao_max)
        && maximo < minimo
    {
        return Err(HrError::Invalid("o máximo não pode ser menor que o mínimo"));
    }

    let pede_cidade = matches!(
        campos.modelo_trabalho.as_deref(),
        Some("presencial" | "hibrido")
    );
    if pede_cidade && campos.cidade.is_none() {
        return Err(HrError::Invalid(
            "presencial e híbrido precisam da cidade onde a pessoa trabalha",
        ));
    }

    if !tem_valor && campos.moeda.is_some() {
        return Err(HrError::Invalid("moeda sem valor não significa nada"));
    }

    Ok(())
}

/// Um texto opcional, aparado, com tamanho mínimo e máximo.
fn texto_aparado(
    objeto: &Map<String, Value>,
    chave: &str,
    maximo: usize,
) -> Result<Option<String>, HrError> {
    let Some(valor) = objeto.get(chave).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let texto = valor
        .as_str()
        .ok_or(HrError::Invalid("Campo invalido"))?
        .trim();

    if texto.is_empty() || texto.chars().count() > maximo {
        return Err(HrError::Invalid("Campo invalido"));
    }

    Ok(Some(texto.to_owned()))
}

/// Um texto opcional que só aceita os valores da lista.
fn opcao_fechada(
    objeto: &Map<String, Value>,
    chave: &str,
    aceitos: &[&str],
) -> Result<Option<String>, HrError> {
    let Some(valor) = objeto.get(chave).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let texto = valor.as_str().ok_or(HrError::Invalid("Campo invalido"))?;

    if !aceitos.contains(&texto) {
        return Err(HrError::Invalid("Campo fora da lista"));
    }

    Ok(Some(texto.to_owned()))
}

/// Um valor inteiro e positivo, quando veio.
fn valor_inteiro(objeto: &Map<String, Value>, chave: &str) -> Result<Option<i32>, HrError> {
    let Some(valor) = objeto.get(chave).filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let numero = valor.as_i64().ok_or(HrError::Invalid(
        "remuneração é em unidade inteira da moeda",
    ))?;

    if numero <= 0 {
        return Err(HrError::Invalid("remuneração precisa ser positiva"));
    }

    i32::try_from(numero)
        .map(Some)
        .map_err(|_erro| HrError::Invalid("remuneração fora do limite"))
}

/// A lista de requisitos: cada item aparado e curto, sem repetido, na ordem digitada.
fn lista_de_requisitos(objeto: &Map<String, Value>) -> Result<Option<Vec<String>>, HrError> {
    let Some(valor) = objeto.get("requisitos").filter(|valor| !valor.is_null()) else {
        return Ok(None);
    };

    let itens = valor
        .as_array()
        .ok_or(HrError::Invalid("Requisitos invalidos"))?;

    if itens.len() > MAX_REQUISITOS {
        return Err(HrError::Invalid("no máximo 12 requisitos"));
    }

    let mut lista: Vec<String> = Vec::with_capacity(itens.len());

    for item in itens {
        let texto = item
            .as_str()
            .ok_or(HrError::Invalid("Requisito invalido"))?
            .trim();

        if texto.is_empty() || texto.chars().count() > MAX_REQUISITO {
            return Err(HrError::Invalid(
                "requisito vazio ou acima de 80 caracteres",
            ));
        }

        if !lista.iter().any(|guardado| guardado == texto) {
            lista.push(texto.to_owned());
        }
    }

    Ok(Some(lista))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;
    use time::macros::datetime;

    use super::{HrError, hiring_change, inicio_do_mes, new_hiring, new_note};

    #[test]
    fn a_note_needs_a_person_a_title_and_a_body() {
        assert_eq!(
            new_note(&json!({ "title": "x", "body": "y" }), "u1"),
            Err(HrError::Invalid("Pessoa da nota obrigatoria"))
        );
        assert_eq!(
            new_note(
                &json!({ "subjectId": "11111111-1111-4111-8111-111111111111", "title": "x" }),
                "u1"
            ),
            Err(HrError::Invalid("Texto da nota obrigatorio"))
        );
    }

    #[test]
    fn a_note_is_private_by_default() {
        let nova = new_note(
            &json!({
                "subjectId": "11111111-1111-4111-8111-111111111111",
                "title": "Feedback",
                "body": "Bom trabalho",
            }),
            "u2",
        )
        .unwrap();

        assert!(nova.private);
        assert_eq!(nova.author_id, "u2");
    }

    #[test]
    fn a_hiring_role_defaults_the_stage_and_the_urgency() {
        let nova = new_hiring(&json!({
            "title": "Dev",
            "dept": "Engenharia",
            "pais": "BR",
            "tipoContrato": "clt",
        }))
        .unwrap();

        assert_eq!(nova.stage.as_str(), "screening");
        assert_eq!(nova.urgency, "Normal");
        assert_eq!(nova.urgency_color, "var(--blue)");
        assert!(nova.open);
        assert_eq!(nova.candidates, 0);
    }

    #[test]
    fn a_hiring_role_keeps_the_announcement_and_the_contract() {
        let nova = new_hiring(&json!({
            "title": "Vaga",
            "dept": "Engenharia",
            "linkVaga": "https://exemplo.com/vagas/1",
            "pais": "br",
            "regiao": "SP",
            "tipoContrato": "CLT",
            "modeloTrabalho": "remoto",
            "senioridade": "pleno",
            "requisitos": ["Node.js", "Postgres", "Node.js"],
            "remuneracaoMin": 5000,
            "remuneracaoMax": 7000,
            "moeda": "brl",
            "periodoRemuneracao": "mes",
        }))
        .unwrap();

        // País, contrato e moeda são gravados no formato que a coluna guarda.
        assert_eq!(nova.pais.as_deref(), Some("BR"));
        assert_eq!(nova.tipo_contrato.as_deref(), Some("clt"));
        assert_eq!(nova.moeda.as_deref(), Some("BRL"));
        // Requisito repetido não vira requisito novo, e a ordem digitada é a da tela.
        assert_eq!(nova.requisitos, vec!["Node.js", "Postgres"]);
        assert_eq!(nova.remuneracao_max, Some(7000));
    }

    #[test]
    fn the_contract_has_to_exist_in_the_country() {
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "US",
                "tipoContrato": "clt",
            })),
            Err(HrError::Invalid("tipo de contrato não existe para o país"))
        );
        assert_eq!(
            new_hiring(&json!({ "title": "Vaga", "dept": "Engenharia", "tipoContrato": "clt" })),
            Err(HrError::Invalid(
                "informe o país para validar o tipo de contrato"
            ))
        );
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "XX",
                "tipoContrato": "clt",
            })),
            Err(HrError::Invalid("pais sem lista de contratos definida"))
        );
    }

    #[test]
    fn a_value_needs_a_currency_a_period_and_a_coherent_range() {
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "remuneracaoMin": 5000,
                "periodoRemuneracao": "mes",
            })),
            Err(HrError::Invalid("informe a moeda do valor"))
        );
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "remuneracaoMin": 5000,
                "moeda": "BRL",
            })),
            Err(HrError::Invalid(
                "informe o período do valor (hora, dia, mes ou ano)"
            ))
        );
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "remuneracaoMax": 5000,
                "moeda": "BRL",
                "periodoRemuneracao": "mes",
            })),
            Err(HrError::Invalid(
                "informe o valor mínimo: o máximo sozinho não forma faixa"
            ))
        );
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "remuneracaoMin": 8000,
                "remuneracaoMax": 5000,
                "moeda": "BRL",
                "periodoRemuneracao": "mes",
            })),
            Err(HrError::Invalid("o máximo não pode ser menor que o mínimo"))
        );
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "moeda": "BRL",
            })),
            Err(HrError::Invalid("moeda sem valor não significa nada"))
        );
    }

    #[test]
    fn a_role_needs_a_country_and_a_contract() {
        // Desde a #972 a vaga nasce com país e contrato: é o país que decide a lista
        // de contratos, e a coluna de contrato é filtro na tela.
        assert_eq!(
            new_hiring(&json!({ "title": "Vaga", "dept": "Engenharia" })),
            Err(HrError::Invalid("informe o país da vaga"))
        );
        assert_eq!(
            new_hiring(&json!({ "title": "Vaga", "dept": "Engenharia", "pais": "BR" })),
            Err(HrError::Invalid("informe o tipo de contrato"))
        );

        // O resto continua opcional: vaga remota, sem remuneração e sem requisitos.
        let nova = new_hiring(&json!({
            "title": "Vaga",
            "dept": "Engenharia",
            "pais": "BR",
            "tipoContrato": "clt",
        }))
        .unwrap();

        assert!(nova.link_vaga.is_none());
        assert!(nova.remuneracao_min.is_none());
        assert_eq!(nova.requisitos, Vec::<String>::new());
    }

    #[test]
    fn onsite_work_needs_a_city() {
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "modeloTrabalho": "presencial",
            })),
            Err(HrError::Invalid(
                "presencial e híbrido precisam da cidade onde a pessoa trabalha"
            ))
        );

        let nova = new_hiring(&json!({
            "title": "Vaga",
            "dept": "Engenharia",
            "pais": "BR",
            "tipoContrato": "clt",
            "modeloTrabalho": "presencial",
            "cidade": "Londrina",
        }))
        .unwrap();

        assert_eq!(nova.cidade.as_deref(), Some("Londrina"));
    }

    #[test]
    fn the_announcement_has_to_be_a_web_address() {
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "linkVaga": "linkedin.com/vagas/1",
            })),
            Err(HrError::Invalid(
                "linkVaga precisa começar com http:// ou https://"
            ))
        );
        assert_eq!(
            new_hiring(&json!({
                "title": "Vaga",
                "dept": "Engenharia",
                "pais": "BR",
                "tipoContrato": "clt",
                "linkVaga": "javascript:alert(1)",
            })),
            Err(HrError::Invalid(
                "linkVaga precisa começar com http:// ou https://"
            ))
        );
    }

    #[test]
    fn the_edit_runs_the_same_rules_on_what_came() {
        // Faixa invertida no corpo é recusada antes de gravar: um estado que a tela
        // não sabe mostrar nunca chega ao banco.
        assert_eq!(
            hiring_change(&json!({
                "remuneracaoMin": 9000,
                "remuneracaoMax": 7000,
                "moeda": "BRL",
                "periodoRemuneracao": "mes",
            })),
            Err(HrError::Invalid("o máximo não pode ser menor que o mínimo"))
        );

        let mudanca = hiring_change(&json!({
            "pais": "US",
            "tipoContrato": "w2",
            "requisitos": ["Go"],
        }))
        .unwrap();

        assert_eq!(mudanca.pais.as_deref(), Some("US"));
        assert_eq!(mudanca.tipo_contrato.as_deref(), Some("w2"));
        assert_eq!(mudanca.requisitos, Some(vec!["Go".to_owned()]));
        // Campo que não veio continua intocado.
        assert!(mudanca.title.is_none());
    }

    #[test]
    fn the_month_starts_at_the_first_day_in_utc() {
        assert_eq!(
            inicio_do_mes(datetime!(2026-12-29 12:00 UTC)),
            datetime!(2026-12-01 00:00 UTC)
        );
    }
}
