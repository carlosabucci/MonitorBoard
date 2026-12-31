//! Resposta das rotas de RH, com os nomes que o app já lê.

use monitorboard_domain::{
    Document, DocumentAck, HiringRole, HrNote, HrNoteView, HrPerson, Kudos, KudosView, PulseSurvey,
};
use monitorboard_http::time::iso8601;
use serde::Serialize;

/// Uma nota de RH.
#[derive(Debug, Clone, Serialize)]
pub struct HrNoteResponse {
    /// Id.
    pub id: String,
    /// De quem é.
    #[serde(rename = "subjectId")]
    pub subject_id: String,
    /// Quem escreveu.
    #[serde(rename = "authorId")]
    pub author_id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Se é privada.
    pub private: bool,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl From<&HrNote> for HrNoteResponse {
    fn from(nota: &HrNote) -> Self {
        Self {
            id: nota.id.clone(),
            subject_id: nota.subject_id.clone(),
            author_id: nota.author_id.clone(),
            title: nota.title.clone(),
            body: nota.body.clone(),
            private: nota.private,
            created_at: iso8601(nota.created_at),
            updated_at: iso8601(nota.updated_at),
        }
    }
}

/// Uma pessoa na resposta.
///
/// `initials` só aparece onde o `select` do Nest traz: o sujeito da nota. Autor e as
/// duas pontas do kudo vêm só com `id` e `name`.
#[derive(Debug, Clone, Serialize)]
pub struct PersonResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais, quando a consulta traz.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub initials: Option<String>,
}

impl PersonResponse {
    /// A pessoa só com id e nome, como o `select` do Nest.
    #[must_use]
    pub fn name_only(pessoa: &HrPerson) -> Self {
        Self {
            id: pessoa.id.clone(),
            name: pessoa.name.clone(),
            initials: None,
        }
    }
}

impl From<&HrPerson> for PersonResponse {
    fn from(pessoa: &HrPerson) -> Self {
        Self {
            id: pessoa.id.clone(),
            name: pessoa.name.clone(),
            initials: Some(pessoa.initials.clone()),
        }
    }
}

/// A nota com as duas pessoas, como o `include` do Nest.
#[derive(Debug, Clone, Serialize)]
pub struct HrNoteViewResponse {
    /// Id.
    pub id: String,
    /// De quem é.
    #[serde(rename = "subjectId")]
    pub subject_id: String,
    /// Quem escreveu.
    #[serde(rename = "authorId")]
    pub author_id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Se é privada.
    pub private: bool,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
    /// De quem é.
    pub subject: Option<PersonResponse>,
    /// Quem escreveu.
    pub author: Option<PersonResponse>,
}

impl From<&HrNoteView> for HrNoteViewResponse {
    fn from(view: &HrNoteView) -> Self {
        Self {
            id: view.note.id.clone(),
            subject_id: view.note.subject_id.clone(),
            author_id: view.note.author_id.clone(),
            title: view.note.title.clone(),
            body: view.note.body.clone(),
            private: view.note.private,
            created_at: iso8601(view.note.created_at),
            updated_at: iso8601(view.note.updated_at),
            subject: view.subject.as_ref().map(PersonResponse::from),
            author: view.author.as_ref().map(PersonResponse::name_only),
        }
    }
}

/// Uma vaga.
#[derive(Debug, Clone, Serialize)]
pub struct HiringRoleResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Departamento.
    pub dept: String,
    /// Etapa.
    pub stage: &'static str,
    /// Candidatos.
    pub candidates: i32,
    /// Prazo.
    pub deadline: Option<String>,
    /// Urgência.
    pub urgency: String,
    /// Cor da urgência.
    #[serde(rename = "urgencyColor")]
    pub urgency_color: String,
    /// Se está aberta.
    pub open: bool,
    /// Anúncio da vaga.
    #[serde(rename = "linkVaga")]
    pub link_vaga: Option<String>,
    /// País do contrato.
    pub pais: Option<String>,
    /// Unidade federativa.
    pub regiao: Option<String>,
    /// Contrato do país.
    #[serde(rename = "tipoContrato")]
    pub tipo_contrato: Option<String>,
    /// Como o trabalho acontece.
    #[serde(rename = "modeloTrabalho")]
    pub modelo_trabalho: Option<String>,
    /// Cidade onde a pessoa trabalha.
    pub cidade: Option<String>,
    /// Senioridade.
    pub senioridade: Option<String>,
    /// Requisitos, na ordem digitada.
    pub requisitos: Vec<String>,
    /// Remuneração mínima.
    #[serde(rename = "remuneracaoMin")]
    pub remuneracao_min: Option<i32>,
    /// Remuneração máxima.
    #[serde(rename = "remuneracaoMax")]
    pub remuneracao_max: Option<i32>,
    /// Moeda do valor.
    pub moeda: Option<String>,
    /// Período do valor.
    #[serde(rename = "periodoRemuneracao")]
    pub periodo_remuneracao: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl From<&HiringRole> for HiringRoleResponse {
    fn from(vaga: &HiringRole) -> Self {
        Self {
            id: vaga.id.clone(),
            title: vaga.title.clone(),
            dept: vaga.dept.clone(),
            stage: vaga.stage.as_str(),
            candidates: vaga.candidates,
            deadline: vaga.deadline.map(iso8601),
            urgency: vaga.urgency.clone(),
            urgency_color: vaga.urgency_color.clone(),
            open: vaga.open,
            link_vaga: vaga.link_vaga.clone(),
            pais: vaga.pais.clone(),
            regiao: vaga.regiao.clone(),
            tipo_contrato: vaga.tipo_contrato.clone(),
            modelo_trabalho: vaga.modelo_trabalho.clone(),
            cidade: vaga.cidade.clone(),
            senioridade: vaga.senioridade.clone(),
            requisitos: vaga.requisitos.clone(),
            remuneracao_min: vaga.remuneracao_min,
            remuneracao_max: vaga.remuneracao_max,
            moeda: vaga.moeda.clone(),
            periodo_remuneracao: vaga.periodo_remuneracao.clone(),
            created_at: iso8601(vaga.created_at),
            updated_at: iso8601(vaga.updated_at),
        }
    }
}

/// Um kudo, como a criação responde.
#[derive(Debug, Clone, Serialize)]
pub struct KudosResponse {
    /// Id.
    pub id: String,
    /// Quem deu.
    #[serde(rename = "giverId")]
    pub giver_id: String,
    /// Quem recebeu.
    #[serde(rename = "toId")]
    pub to_id: String,
    /// Mensagem.
    pub message: String,
    /// Categoria, nula nos kudos anteriores à #1129.
    pub categoria: Option<&'static str>,
    /// Quando.
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

impl From<&Kudos> for KudosResponse {
    fn from(kudos: &Kudos) -> Self {
        Self {
            id: kudos.id.clone(),
            giver_id: kudos.giver_id.clone(),
            to_id: kudos.to_id.clone(),
            message: kudos.message.clone(),
            categoria: kudos
                .categoria
                .map(monitorboard_domain::CategoriaDeKudo::as_str),
            created_at: iso8601(kudos.created_at),
        }
    }
}

/// Um documento na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct DocumentResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Tipo.
    pub kind: &'static str,
    /// De quem é.
    pub scope: &'static str,
    /// A pessoa, quando o escopo é `pessoa`.
    #[serde(rename = "subjectId")]
    pub subject_id: Option<String>,
    /// O anexo com os bytes.
    #[serde(rename = "attachmentId")]
    pub attachment_id: String,
    /// Versão corrente.
    pub version: i32,
    /// De quando vale.
    #[serde(rename = "validFrom")]
    pub valid_from: Option<String>,
    /// Até quando vale.
    #[serde(rename = "expiresAt")]
    pub expires_at: Option<String>,
    /// Confidencial.
    pub confidential: bool,
    /// Exige leitura registrada.
    #[serde(rename = "requiresAck")]
    pub requires_ack: bool,
    /// Quem publicou.
    #[serde(rename = "createdById")]
    pub created_by_id: String,
    /// Quando foi criado.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Quando mudou.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl From<&Document> for DocumentResponse {
    fn from(documento: &Document) -> Self {
        Self {
            id: documento.id.clone(),
            title: documento.title.clone(),
            kind: documento.kind.as_str(),
            scope: documento.scope.as_str(),
            subject_id: documento.subject_id.clone(),
            attachment_id: documento.attachment_id.clone(),
            version: documento.version,
            valid_from: documento.valid_from.map(iso8601),
            expires_at: documento.expires_at.map(iso8601),
            confidential: documento.confidential,
            requires_ack: documento.requires_ack,
            created_by_id: documento.created_by_id.clone(),
            created_at: iso8601(documento.created_at),
            updated_at: iso8601(documento.updated_at),
        }
    }
}

/// Um pedido de aceite na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct DocumentAckResponse {
    /// A pessoa.
    #[serde(rename = "userId")]
    pub user_id: String,
    /// A versão a que se refere.
    pub version: i32,
    /// Quando foi pedido.
    #[serde(rename = "requestedAt")]
    pub requested_at: String,
    /// Quando leu; nulo enquanto está pendente.
    #[serde(rename = "ackedAt")]
    pub acked_at: Option<String>,
}

impl From<&DocumentAck> for DocumentAckResponse {
    fn from(aceite: &DocumentAck) -> Self {
        Self {
            user_id: aceite.user_id.clone(),
            version: aceite.version,
            requested_at: iso8601(aceite.requested_at),
            acked_at: aceite.acked_at.map(iso8601),
        }
    }
}

/// O documento com os aceites, que é o que a tela de gestão mostra.
#[derive(Debug, Clone, Serialize)]
pub struct DocumentDetailResponse {
    /// O documento, achatado como no resto das respostas de RH.
    #[serde(flatten)]
    pub documento: DocumentResponse,
    /// Os pedidos e aceites, de todas as versões.
    pub acks: Vec<DocumentAckResponse>,
}

/// A URL assinada do arquivo, com validade curta.
#[derive(Debug, Clone, Serialize)]
pub struct DocumentDownloadResponse {
    /// A URL assinada.
    pub url: String,
    /// Até quando ela vale.
    #[serde(rename = "expiresAt")]
    pub expires_at: String,
}

/// O kudo com as duas pessoas.
#[derive(Debug, Clone, Serialize)]
pub struct KudosViewResponse {
    /// Id.
    pub id: String,
    /// Quem deu.
    #[serde(rename = "giverId")]
    pub giver_id: String,
    /// Quem recebeu.
    #[serde(rename = "toId")]
    pub to_id: String,
    /// Mensagem.
    pub message: String,
    /// Categoria, nula nos kudos anteriores à #1129. O Nest devolve a chave
    /// sempre, com `null` quando não há — o contrato compara campo a campo.
    pub categoria: Option<&'static str>,
    /// Quando.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Quem deu.
    pub giver: Option<PersonResponse>,
    /// Quem recebeu.
    pub receiver: Option<PersonResponse>,
}

impl From<&KudosView> for KudosViewResponse {
    fn from(view: &KudosView) -> Self {
        Self {
            id: view.kudos.id.clone(),
            giver_id: view.kudos.giver_id.clone(),
            to_id: view.kudos.to_id.clone(),
            message: view.kudos.message.clone(),
            categoria: view
                .kudos
                .categoria
                .map(monitorboard_domain::CategoriaDeKudo::as_str),
            created_at: iso8601(view.kudos.created_at),
            giver: view.giver.as_ref().map(PersonResponse::name_only),
            receiver: view.receiver.as_ref().map(PersonResponse::name_only),
        }
    }
}

/// A pesquisa de pulse.
#[derive(Debug, Clone, Serialize)]
pub struct SurveyResponse {
    /// Id.
    pub id: String,
    /// Semana.
    pub week: i32,
    /// Ano.
    pub year: i32,
    /// Satisfação; `null` com respondentes de menos.
    pub satisfaction: Option<i32>,
    /// Carga de trabalho; `null` com respondentes de menos.
    pub workload: Option<i32>,
    /// Reconhecimento; `null` com respondentes de menos.
    pub recognition: Option<i32>,
    /// Alinhamento; `null` com respondentes de menos.
    pub alignment: Option<i32>,
    /// Quantos responderam.
    #[serde(rename = "responseCount")]
    pub response_count: i32,
    /// Quantos eram esperados.
    #[serde(rename = "totalExpected")]
    pub total_expected: i32,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

impl From<&PulseSurvey> for SurveyResponse {
    fn from(pesquisa: &PulseSurvey) -> Self {
        // Pulse é anônimo por desenho: com menos de três respondentes o número
        // identifica quem respondeu, então ele não sai. O que identifica a
        // pesquisa (semana, ano, quantos responderam) continua.
        let publica = pesquisa.publica();
        let nota = |valor: i32| if publica { Some(valor) } else { None };

        Self {
            id: pesquisa.id.clone(),
            week: pesquisa.week,
            year: pesquisa.year,
            satisfaction: nota(pesquisa.satisfaction),
            workload: nota(pesquisa.workload),
            recognition: nota(pesquisa.recognition),
            alignment: nota(pesquisa.alignment),
            response_count: pesquisa.response_count,
            total_expected: pesquisa.total_expected,
            created_at: iso8601(pesquisa.created_at),
        }
    }
}

/// Uma pessoa do topo de reconhecimento.
#[derive(Debug, Clone, Serialize)]
pub struct TopResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub nome: String,
    /// Iniciais.
    pub iniciais: String,
    /// Quantos kudos recebeu.
    pub kudos: i64,
}

/// Quantos kudos do mês caíram em cada categoria.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct CategoriaDoMesResponse {
    /// A categoria.
    pub categoria: &'static str,
    /// Quantos kudos.
    pub kudos: i64,
}

/// Os agregados do pulse.
#[derive(Debug, Clone, Serialize)]
pub struct AgregadosResponse {
    /// Kudos dados no mês corrente.
    #[serde(rename = "totalMes")]
    pub total_mes: i64,
    /// Quantas pessoas diferentes receberam kudo no mês.
    #[serde(rename = "pessoasReconhecidas")]
    pub pessoas_reconhecidas: i64,
    /// Pessoas ativas na empresa.
    #[serde(rename = "pessoasTotal")]
    pub pessoas_total: i64,
    /// Top 5 de quem mais recebeu kudo no mês.
    #[serde(rename = "topReconhecidos")]
    pub top_reconhecidos: Vec<TopResponse>,
    /// Saúde do time, que é a satisfação da última pesquisa.
    pub saude: Option<i32>,
    /// Quantos kudos do mês por categoria; lista vazia quando nenhum tem categoria.
    #[serde(rename = "categoriasMes")]
    pub categorias_mes: Vec<CategoriaDoMesResponse>,
    /// Reação enviada: `null`, o schema não tem.
    #[serde(rename = "reacoesEnviadas")]
    pub reacoes_enviadas: Option<serde_json::Value>,
}

/// O pulse inteiro.
#[derive(Debug, Clone, Serialize)]
pub struct PulseResponse {
    /// A última pesquisa, quando existe.
    pub survey: Option<SurveyResponse>,
    /// Os últimos kudos.
    pub kudos: Vec<KudosViewResponse>,
    /// Os agregados da tela.
    pub agregados: AgregadosResponse,
}

impl SurveyResponse {
    /// A pesquisa que a tela do pulse mostra quando se pede um ciclo.
    ///
    /// Os números do ciclo entram nos mesmos campos que a pesquisa semanal preenche: a
    /// média geral vira satisfação, e as perguntas 2 a 4 viram carga, reconhecimento e
    /// alinhamento — a ordem em que a tela já as desenha. Pergunta que o ciclo não tem
    /// sai nula, e abaixo do mínimo de respondentes nada sai, como na pesquisa.
    #[must_use]
    pub fn do_ciclo(
        resumo: &crate::pulse::PulseCycleSummary,
        lado: &crate::pulse::ComparedCycle,
    ) -> Self {
        let data = resumo.cycle.starts_at.date();
        let semana = data.iso_week();
        let ano = data.year();
        let nota = |position: i32| {
            lado.questions
                .iter()
                .find(|pergunta| pergunta.position == position)
                .and_then(|pergunta| pergunta.score)
        };

        Self {
            id: resumo.cycle.id.clone(),
            week: i32::from(semana),
            year: ano,
            satisfaction: resumo.average,
            workload: nota(2),
            recognition: nota(3),
            alignment: nota(4),
            response_count: i32::try_from(resumo.counts.respondents).unwrap_or(0),
            total_expected: i32::try_from(resumo.counts.guests).unwrap_or(0),
            created_at: iso8601(resumo.cycle.created_at),
        }
    }
}

/// Um ciclo de pulse na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct PulseCycleResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Quando começou.
    #[serde(rename = "startsAt")]
    pub starts_at: String,
    /// Quando termina.
    #[serde(rename = "endsAt")]
    pub ends_at: Option<String>,
    /// Aberto ou fechado.
    pub status: &'static str,
    /// Quem abriu.
    #[serde(rename = "createdById")]
    pub created_by_id: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Quando fechou.
    #[serde(rename = "closedAt")]
    pub closed_at: Option<String>,
    /// Quantos foram convidados.
    pub guests: i64,
    /// Quantos responderam.
    pub respondents: i64,
    /// eNPS; `null` com respondentes de menos.
    pub enps: Option<i32>,
    /// Média geral, de 0 a 100; `null` com respondentes de menos.
    pub average: Option<i32>,
}

impl From<&crate::pulse::PulseCycleSummary> for PulseCycleResponse {
    fn from(resumo: &crate::pulse::PulseCycleSummary) -> Self {
        Self {
            id: resumo.cycle.id.clone(),
            name: resumo.cycle.name.clone(),
            starts_at: iso8601(resumo.cycle.starts_at),
            ends_at: resumo.cycle.ends_at.map(iso8601),
            status: resumo.cycle.status.as_str(),
            created_by_id: resumo.cycle.created_by_id.clone(),
            created_at: iso8601(resumo.cycle.created_at),
            closed_at: resumo.cycle.closed_at.map(iso8601),
            guests: resumo.counts.guests,
            respondents: resumo.counts.respondents,
            enps: resumo.enps,
            average: resumo.average,
        }
    }
}

/// Uma pergunta de ciclo na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct PulseQuestionResponse {
    /// Id.
    pub id: String,
    /// Ordem.
    pub position: i32,
    /// O texto congelado no ciclo.
    pub text: String,
    /// A maior nota possível.
    #[serde(rename = "maxScore")]
    pub max_score: i32,
}

impl From<&monitorboard_domain::PulseCycleQuestion> for PulseQuestionResponse {
    fn from(pergunta: &monitorboard_domain::PulseCycleQuestion) -> Self {
        Self {
            id: pergunta.id.clone(),
            position: pergunta.position,
            text: pergunta.text.clone(),
            max_score: pergunta.max_score,
        }
    }
}

/// A nota de uma pergunta num ciclo.
#[derive(Debug, Clone, Serialize)]
pub struct QuestionScoreResponse {
    /// Ordem.
    pub position: i32,
    /// O texto.
    pub text: String,
    /// Média de 0 a 100; `null` com respondentes de menos.
    pub score: Option<i32>,
}

/// Um lado da comparação.
#[derive(Debug, Clone, Serialize)]
pub struct ComparedCycleResponse {
    /// Id do ciclo.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Quando começou.
    #[serde(rename = "startsAt")]
    pub starts_at: String,
    /// As perguntas com as notas.
    pub questions: Vec<QuestionScoreResponse>,
}

/// Os dois ciclos lado a lado.
#[derive(Debug, Clone, Serialize)]
pub struct ComparisonResponse {
    /// O ciclo pedido.
    pub cycle: ComparedCycleResponse,
    /// O ciclo com que se compara.
    pub against: ComparedCycleResponse,
}

impl From<&crate::pulse::ComparedCycle> for ComparedCycleResponse {
    fn from(lado: &crate::pulse::ComparedCycle) -> Self {
        Self {
            id: lado.cycle.id.clone(),
            name: lado.cycle.name.clone(),
            starts_at: iso8601(lado.cycle.starts_at),
            questions: lado
                .questions
                .iter()
                .map(|pergunta| QuestionScoreResponse {
                    position: pergunta.position,
                    text: pergunta.text.clone(),
                    score: pergunta.score,
                })
                .collect(),
        }
    }
}

/// O link público de candidatura na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct PublicLinkResponse {
    /// A URL completa que o candidato abre.
    pub url: String,
    /// O token, para a tela mostrar sem montar a URL de novo.
    pub token: String,
    /// Até quando vale, quando o RH marcou prazo.
    #[serde(rename = "expiresAt")]
    pub expires_at: Option<String>,
}

/// A vaga como a página pública a vê.
#[derive(Debug, Clone, Serialize)]
pub struct PublicRoleResponse {
    /// Título.
    pub title: String,
    /// Departamento.
    pub dept: String,
    /// Como o trabalho acontece.
    #[serde(rename = "modeloTrabalho")]
    pub modelo_trabalho: Option<String>,
    /// Contrato.
    #[serde(rename = "tipoContrato")]
    pub tipo_contrato: Option<String>,
    /// Cidade, quando exige.
    pub cidade: Option<String>,
    /// Senioridade.
    pub senioridade: Option<String>,
    /// Requisitos, na ordem digitada.
    pub requisitos: Vec<String>,
    /// Remuneração mínima.
    #[serde(rename = "remuneracaoMin")]
    pub remuneracao_min: Option<i32>,
    /// Remuneração máxima.
    #[serde(rename = "remuneracaoMax")]
    pub remuneracao_max: Option<i32>,
    /// Moeda.
    pub moeda: Option<String>,
    /// País do contrato.
    pub pais: Option<String>,
    /// Se a vaga ainda aceita candidatura.
    pub open: bool,
}

impl From<&monitorboard_domain::PublicOpening> for PublicRoleResponse {
    fn from(abertura: &monitorboard_domain::PublicOpening) -> Self {
        Self {
            title: abertura.role.title.clone(),
            dept: abertura.role.dept.clone(),
            modelo_trabalho: abertura.role.modelo_trabalho.clone(),
            tipo_contrato: abertura.role.tipo_contrato.clone(),
            cidade: abertura.role.cidade.clone(),
            senioridade: abertura.role.senioridade.clone(),
            requisitos: abertura.role.requisitos.clone(),
            remuneracao_min: abertura.role.remuneracao_min,
            remuneracao_max: abertura.role.remuneracao_max,
            moeda: abertura.role.moeda.clone(),
            pais: abertura.role.pais.clone(),
            open: abertura.open,
        }
    }
}
/// Uma ausência na resposta.
///
/// `kind` é nulo para ausência médica de outra pessoa quando quem lê não é do RH: o dado
/// sensível não sai, e a tela mostra "Indisponível".
#[derive(Debug, Clone, Serialize)]
pub struct AbsenceResponse {
    /// Id.
    pub id: String,
    /// De quem é.
    #[serde(rename = "userId")]
    pub user_id: String,
    /// Tipo, quando quem lê pode ver.
    pub kind: Option<&'static str>,
    /// Primeiro dia.
    #[serde(rename = "startDate")]
    pub start_date: String,
    /// Último dia.
    #[serde(rename = "endDate")]
    pub end_date: String,
    /// Dias úteis.
    pub days: i32,
    /// Estado.
    pub status: &'static str,
    /// Observação de quem pediu.
    pub note: Option<String>,
    /// Quem decidiu.
    #[serde(rename = "approvedById")]
    pub approved_by_id: Option<String>,
    /// Quando decidiu.
    #[serde(rename = "approvedAt")]
    pub approved_at: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl AbsenceResponse {
    /// A ausência, com o tipo escondido quando quem lê não pode vê-lo.
    #[must_use]
    pub fn com_visibilidade(
        ausencia: &monitorboard_domain::Absence,
        quem: &crate::absence::Viewer,
    ) -> Self {
        let esconder = ausencia.kind.sensivel() && !quem.rh && ausencia.user_id != quem.id;

        Self {
            id: ausencia.id.clone(),
            user_id: ausencia.user_id.clone(),
            kind: (!esconder).then(|| ausencia.kind.as_str()),
            start_date: ausencia.start_date.to_string(),
            end_date: ausencia.end_date.to_string(),
            days: ausencia.days,
            status: ausencia.status.as_str(),
            note: ausencia.note.clone(),
            approved_by_id: ausencia.approved_by_id.clone(),
            approved_at: ausencia.approved_at.map(iso8601),
            created_at: iso8601(ausencia.created_at),
            updated_at: iso8601(ausencia.updated_at),
        }
    }
}

/// O pedido criado, com o aviso de sobreposição.
#[derive(Debug, Clone, Serialize)]
pub struct CreatedAbsenceResponse {
    /// A ausência.
    #[serde(flatten)]
    pub absence: AbsenceResponse,
    /// Outras ausências da mesma pessoa que cruzam o período.
    pub overlaps: Vec<AbsenceResponse>,
}

/// O saldo de férias.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct BalanceResponse {
    /// Dias de direito.
    #[serde(rename = "accruedDays")]
    pub accrued_days: i32,
    /// Dias gozados.
    #[serde(rename = "takenDays")]
    pub taken_days: i32,
    /// Dias pendentes de decisão.
    #[serde(rename = "pendingDays")]
    pub pending_days: i32,
    /// Dias disponíveis.
    #[serde(rename = "availableDays")]
    pub available_days: i32,
}

/// Quem está fora num dia.
#[derive(Debug, Clone, Serialize)]
pub struct AwayResponse {
    /// A pessoa.
    #[serde(rename = "userId")]
    pub user_id: String,
    /// Nome.
    pub name: String,
    /// Quando volta.
    #[serde(rename = "backOn")]
    pub back_on: String,
    /// O tipo, quando quem lê pode ver.
    pub kind: Option<&'static str>,
}

/// A regra de um tipo de ausência.
#[derive(Debug, Clone, Serialize)]
pub struct AbsenceRuleResponse {
    /// Tipo.
    pub kind: &'static str,
    /// Dias de direito.
    #[serde(rename = "entitlementDays")]
    pub entitlement_days: i32,
    /// Meses do período aquisitivo.
    #[serde(rename = "accrualMonths")]
    pub accrual_months: i32,
    /// Antecedência mínima.
    #[serde(rename = "minNoticeDays")]
    pub min_notice_days: i32,
    /// Dias que podem ficar pendentes.
    #[serde(rename = "maxPendingDays")]
    pub max_pending_days: i32,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl From<&monitorboard_domain::AbsenceRule> for AbsenceRuleResponse {
    fn from(regra: &monitorboard_domain::AbsenceRule) -> Self {
        Self {
            kind: regra.kind.as_str(),
            entitlement_days: regra.entitlement_days,
            accrual_months: regra.accrual_months,
            min_notice_days: regra.min_notice_days,
            max_pending_days: regra.max_pending_days,
            updated_at: iso8601(regra.updated_at),
        }
    }
}
