import { useState } from "react";
import { Button, Field, Modal, Select } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import type { ModeloTrabalho, PeriodoRemuneracao, Senioridade, TipoDeContrato, UrgenciaDaVaga } from "../../api";

/**
 * Formulário de vaga, aberto pelo "Nova vaga" da Contratação (#800).
 *
 * O botão estava na faixa da tela e não fazia nada — clicava e não acontecia
 * nada, o que é pior que não ter botão. A rota de criação já existia na API
 * (`POST /hr/hiring`, `HiringRoleSchema`): título e departamento são
 * obrigatórios, a etapa nasce em `screening`, o prazo é data e a urgência é
 * texto com a cor da etiqueta.
 *
 * A #952 trouxe o que o dono pediu olhando o formulário: o link do anúncio
 * (LinkedIn e afins), país e região, o tipo de contrato que muda com o país
 * (CLT/PJ no Brasil, W-2/1099 nos Estados Unidos) e a remuneração com moeda e
 * período. O contrato não é lista livre: é a lista do país, porque `clt` não
 * existe para os Estados Unidos e a API recusa — a tela não oferece o que a
 * API vai recusar.
 *
 * A urgência é gravada como chave estável (`alta`), não como o rótulo da tela:
 * o banco não guarda idioma, e a tela traduz na hora de desenhar a etiqueta.
 */

export type DadosDaNovaVaga = {
  titulo: string;
  departamento: string;
  urgencia: UrgenciaDaVaga;
  /** Data no formato do `<input type="date">` (`2026-12-30`); sem ela, a vaga nasce sem prazo. */
  prazo?: string;
  /** Link do anúncio, já validado como http(s). */
  linkVaga?: string;
  /** País em ISO 3166-1 alpha-2 (`BR`, `US`). É ele que decide a lista de contratos. */
  pais: string;
  /** Estado ou província, quando muda o contrato. */
  regiao?: string;
  tipoContrato: TipoDeContrato;
  /** Valor fixo quando só ele vem; piso quando vem com o máximo. */
  remuneracaoMin?: number;
  /** Teto da faixa. Ausente = valor único. */
  remuneracaoMax?: number;
  moeda?: string;
  periodoRemuneracao?: PeriodoRemuneracao;
  modeloTrabalho?: ModeloTrabalho;
  /** Obrigatória quando o modelo é presencial ou híbrido (#954). */
  cidade?: string;
  senioridade?: Senioridade;
  /** Um requisito por linha, até 12, 80 caracteres cada. */
  requisitos?: string[];
};

const URGENCIAS: { chave: UrgenciaDaVaga; rotulo: ChaveSemVariaveis }[] = [
  { chave: "baixa", rotulo: "contratacao.urgencia.baixa" },
  { chave: "normal", rotulo: "contratacao.urgencia.normal" },
  { chave: "alta", rotulo: "contratacao.urgencia.alta" },
];

type Pais = {
  codigo: string;
  rotulo: ChaveSemVariaveis;
  /** Moeda sugerida ao escolher o país; o campo continua editável. */
  moeda: string;
  contratos: { valor: TipoDeContrato; rotulo: ChaveSemVariaveis }[];
};

/**
 * Países com lista de contrato fechada na API (#952). É um mapa e não um `if`:
 * acrescentar um país é uma entrada aqui e a mesma lista no serviço da API.
 */
const PAISES: Pais[] = [
  {
    codigo: "BR",
    rotulo: "contratacao.pais.br",
    moeda: "BRL",
    contratos: [
      { valor: "clt", rotulo: "contratacao.contrato.clt" },
      { valor: "pj", rotulo: "contratacao.contrato.pj" },
      { valor: "estagio", rotulo: "contratacao.contrato.estagio" },
      { valor: "temporario", rotulo: "contratacao.contrato.temporario" },
    ],
  },
  {
    codigo: "US",
    rotulo: "contratacao.pais.us",
    moeda: "USD",
    contratos: [
      { valor: "w2", rotulo: "contratacao.contrato.w2" },
      { valor: "1099", rotulo: "contratacao.contrato.1099" },
      { valor: "c2c", rotulo: "contratacao.contrato.c2c" },
      { valor: "estagio", rotulo: "contratacao.contrato.estagio" },
    ],
  },
];

/** Onde a pessoa trabalha (#954). Presencial e híbrido pedem cidade. */
const MODELOS: { valor: ModeloTrabalho; rotulo: ChaveSemVariaveis }[] = [
  { valor: "remoto", rotulo: "contratacao.modelo.remoto" },
  { valor: "hibrido", rotulo: "contratacao.modelo.hibrido" },
  { valor: "presencial", rotulo: "contratacao.modelo.presencial" },
];

const SENIORIDADES: { valor: Senioridade; rotulo: ChaveSemVariaveis }[] = [
  { valor: "estagio", rotulo: "contratacao.senioridade.estagio" },
  { valor: "junior", rotulo: "contratacao.senioridade.junior" },
  { valor: "pleno", rotulo: "contratacao.senioridade.pleno" },
  { valor: "senior", rotulo: "contratacao.senioridade.senior" },
  { valor: "especialista", rotulo: "contratacao.senioridade.especialista" },
];

/** A API recusa mais que isto, e recusa requisito vazio ou acima de 80. */
const MAXIMO_DE_REQUISITOS = 12;
const TAMANHO_DO_REQUISITO = 80;

/** Moedas oferecidas na vaga: as que aparecem nos anúncios que a tela recebe. */
const MOEDAS = ["BRL", "USD", "EUR", "GBP", "CAD", "MXN"];

const PERIODOS: { valor: PeriodoRemuneracao; rotulo: ChaveSemVariaveis }[] = [
  { valor: "hora", rotulo: "contratacao.periodo.hora" },
  { valor: "dia", rotulo: "contratacao.periodo.dia" },
  { valor: "mes", rotulo: "contratacao.periodo.mes" },
  { valor: "ano", rotulo: "contratacao.periodo.ano" },
];

export type NovaVagaModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  /** Quem grava é o `App`; erro aqui vira mensagem no formulário, não toast solto. */
  aoCriar: (dados: DadosDaNovaVaga) => Promise<void> | void;
};

export function NovaVagaModal({ aberto, aoFechar, aoCriar }: NovaVagaModalProps) {
  const [titulo, setTitulo] = useState("");
  const [departamento, setDepartamento] = useState("");
  const [urgencia, setUrgencia] = useState<UrgenciaDaVaga>("normal");
  const [prazo, setPrazo] = useState("");
  const [link, setLink] = useState("");
  const [pais, setPais] = useState("");
  const [regiao, setRegiao] = useState("");
  const [contrato, setContrato] = useState("");
  const [remuneracaoMin, setRemuneracaoMin] = useState("");
  const [remuneracaoMax, setRemuneracaoMax] = useState("");
  const [moeda, setMoeda] = useState("");
  const [periodo, setPeriodo] = useState("");
  const [modeloTrabalho, setModeloTrabalho] = useState("");
  const [cidade, setCidade] = useState("");
  const [senioridade, setSenioridade] = useState("");
  const [requisitos, setRequisitos] = useState("");
  const [erroCidade, setErroCidade] = useState("");
  const [erroRequisitos, setErroRequisitos] = useState("");
  const [erroTitulo, setErroTitulo] = useState("");
  const [erroDepartamento, setErroDepartamento] = useState("");
  const [erroPrazo, setErroPrazo] = useState("");
  const [erroLink, setErroLink] = useState("");
  const [erroPais, setErroPais] = useState("");
  const [erroContrato, setErroContrato] = useState("");
  const [erroRemuneracao, setErroRemuneracao] = useState("");
  const [erroMoeda, setErroMoeda] = useState("");
  const [erroPeriodo, setErroPeriodo] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const contratosDoPais = PAISES.find((p) => p.codigo === pais)?.contratos ?? [];
  /** Presencial e híbrido pedem cidade (#954). */
  const precisaCidade = modeloTrabalho === "presencial" || modeloTrabalho === "hibrido";

  const limpar = () => {
    setTitulo("");
    setDepartamento("");
    setUrgencia("normal");
    setPrazo("");
    setLink("");
    setPais("");
    setRegiao("");
    setContrato("");
    setRemuneracaoMin("");
    setRemuneracaoMax("");
    setMoeda("");
    setPeriodo("");
    setModeloTrabalho("");
    setCidade("");
    setSenioridade("");
    setRequisitos("");
    setErroCidade("");
    setErroRequisitos("");
    setErroTitulo("");
    setErroDepartamento("");
    setErroPrazo("");
    setErroLink("");
    setErroPais("");
    setErroContrato("");
    setErroRemuneracao("");
    setErroMoeda("");
    setErroPeriodo("");
    setErro("");
  };

  const fechar = () => {
    limpar();
    aoFechar();
  };

  /**
   * Trocar o país troca a lista de contratos, e o contrato escolhido antes pode
   * não existir no novo país (`clt` não existe para `US`): ele é limpo, em vez
   * de ficar marcado num campo que a API vai recusar. A moeda acompanha o país
   * como sugestão, mas só quando ninguém digitou outra — quem já escreveu a
   * moeda da vaga não perde o que escreveu.
   */
  const trocarPais = (codigo: string) => {
    setPais(codigo);
    setContrato("");
    setErroPais("");
    setErroContrato("");
    const sugestao = PAISES.find((p) => p.codigo === codigo)?.moeda;
    if (sugestao) setMoeda(sugestao);
  };

  const criar = async () => {
    const tituloLimpo = titulo.trim();
    const departamentoLimpo = departamento.trim();
    // Os dois erros aparecem juntos: quem esqueceu os dois campos não deve
    // descobrir o segundo só depois de corrigir o primeiro.
    // O prazo é digitado em dd/mm/aaaa, o formato que a pessoa lê aqui: o
    // campo nativo de data segue o idioma do navegador, não o da tela, e saía
    // como mm/dd/aaaa.
    const dataIso = prazo.trim() ? paraIso(prazo) : undefined;
    const linkLimpo = link.trim();
    const linkOk = linkLimpo === "" || /^https?:\/\/\S+$/i.test(linkLimpo);
    const minimo = somenteNumero(remuneracaoMin);
    const maximo = somenteNumero(remuneracaoMax);
    const temValor = minimo !== undefined || maximo !== undefined;
    const faixaOk = minimo === undefined || maximo === undefined || maximo >= minimo;
    const moedaLimpa = moeda.trim().toUpperCase();
    const moedaOk = /^[A-Z]{3}$/.test(moedaLimpa);

    setErroTitulo(tituloLimpo ? "" : texto("contratacao.nova.semTitulo"));
    setErroDepartamento(departamentoLimpo ? "" : texto("contratacao.nova.semDepartamento"));
    setErroPrazo(prazo.trim() && !dataIso ? texto("contratacao.nova.dataInvalida") : "");
    setErroLink(linkOk ? "" : texto("contratacao.nova.linkInvalido"));
    setErroPais(pais ? "" : texto("contratacao.nova.semPais"));
    setErroContrato(contrato ? "" : texto("contratacao.nova.semContrato"));
    // Faixa invertida é erro de valor; moeda e período faltando são erro do
    // par que dá sentido ao número ("R$ 5.000" sem período não diz nada).
    setErroRemuneracao(!faixaOk ? texto("contratacao.nova.faixaInvertida") : "");
    setErroMoeda(temValor && !moedaOk ? texto("contratacao.nova.remuneracaoIncompleta") : "");
    setErroPeriodo(temValor && !periodo ? texto("contratacao.nova.remuneracaoIncompleta") : "");

    // Presencial e híbrido precisam de cidade: a API recusa a vaga sem ela, e
    // "onde fica" é a primeira pergunta de quem lê o anúncio (#954).
    const cidadeLimpa = cidade.trim();
    const linhasDeRequisito = requisitos
      .split("\n")
      .map((linha) => linha.trim())
      .filter(Boolean);
    const requisitosUnicos = [...new Set(linhasDeRequisito)];
    const requisitosOk =
      requisitosUnicos.length <= MAXIMO_DE_REQUISITOS &&
      requisitosUnicos.every((item) => item.length <= TAMANHO_DO_REQUISITO);

    setErroCidade(precisaCidade && !cidadeLimpa ? texto("contratacao.nova.semCidade") : "");
    setErroRequisitos(!requisitosOk ? texto("contratacao.nova.requisitosInvalidos") : "");

    const valido =
      (!precisaCidade || Boolean(cidadeLimpa)) &&
      requisitosOk &&
      Boolean(tituloLimpo) &&
      Boolean(departamentoLimpo) &&
      (!prazo.trim() || Boolean(dataIso)) &&
      linkOk &&
      Boolean(pais) &&
      Boolean(contrato) &&
      faixaOk &&
      (!temValor || (moedaOk && Boolean(periodo)));
    if (!valido) return;

    setErro("");
    setSalvando(true);
    try {
      await aoCriar({
        titulo: tituloLimpo,
        departamento: departamentoLimpo,
        urgencia,
        prazo: dataIso,
        linkVaga: linkLimpo || undefined,
        pais,
        regiao: regiao.trim() || undefined,
        tipoContrato: contrato as TipoDeContrato,
        remuneracaoMin: minimo,
        remuneracaoMax: maximo,
        moeda: temValor ? moedaLimpa : undefined,
        periodoRemuneracao: temValor ? (periodo as PeriodoRemuneracao) : undefined,
        modeloTrabalho: (modeloTrabalho || undefined) as ModeloTrabalho | undefined,
        cidade: precisaCidade && cidadeLimpa ? cidadeLimpa : undefined,
        senioridade: (senioridade || undefined) as Senioridade | undefined,
        requisitos: requisitosUnicos.length > 0 ? requisitosUnicos : undefined,
      });
      limpar();
      aoFechar();
    } catch {
      setErro(texto("contratacao.nova.erro"));
    } finally {
      setSalvando(false);
    }
  };

  const linha = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 } as const;

  return (
    <Modal
      aberto={aberto}
      onFechar={fechar}
      titulo={texto("contratacao.nova.titulo")}
      tamanho="md"
      rotuloFechar={texto("contratacao.nova.cancelar")}
      acoes={
        <>
          <Button variante="fantasma" onClick={fechar}>
            {texto("contratacao.nova.cancelar")}
          </Button>
          <Button variante="primaria" onClick={() => void criar()} carregando={salvando}>
            {texto("contratacao.nova.criar")}
          </Button>
        </>
      }
    >
      <form
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void criar();
        }}
      >
        <Field
          rotulo={texto("contratacao.nova.campoTitulo")}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          erro={erroTitulo || undefined}
          autoFocus
        />
        <Field
          rotulo={texto("contratacao.nova.campoDepartamento")}
          value={departamento}
          onChange={(e) => setDepartamento(e.target.value)}
          erro={erroDepartamento || undefined}
        />
        <Field
          rotulo={texto("contratacao.nova.campoLink")}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          erro={erroLink || undefined}
          inputMode="url"
        />
        <div style={linha}>
          <Select
            rotulo={texto("contratacao.nova.campoPais")}
            obrigatorio
            vazio={texto("contratacao.nova.escolhaPais")}
            value={pais}
            onChange={(e) => trocarPais(e.target.value)}
            erro={erroPais || undefined}
            opcoes={PAISES.map((p) => ({ valor: p.codigo, rotulo: texto(p.rotulo) }))}
          />
          <Field
            rotulo={texto("contratacao.nova.campoRegiao")}
            dica={texto("contratacao.nova.regiaoDica")}
            value={regiao}
            onChange={(e) => setRegiao(e.target.value)}
          />
        </div>
        <div style={linha}>
          {/* O contrato só abre depois do país: a lista é a do país, e um campo
              vazio e desabilitado diz isso melhor do que uma lista errada. */}
          <Select
            rotulo={texto("contratacao.nova.campoContrato")}
            obrigatorio
            vazio={pais ? texto("contratacao.nova.escolhaContrato") : texto("contratacao.nova.escolhaPaisPrimeiro")}
            value={contrato}
            onChange={(e) => {
              setContrato(e.target.value);
              setErroContrato("");
            }}
            erro={erroContrato || undefined}
            disabled={!pais}
            opcoes={contratosDoPais.map((c) => ({ valor: c.valor, rotulo: texto(c.rotulo) }))}
          />
          <label className="mb-field">
            <span className="mb-field__label">{texto("contratacao.nova.campoPrazo")}</span>
            <span className="mb-field__control">
              <input
                className="mb-field__input"
                type="text"
                inputMode="numeric"
                placeholder={texto("contratacao.nova.prazoPlaceholder")}
                value={prazo}
                onChange={(e) => setPrazo(e.target.value)}
                aria-describedby={erroPrazo ? "nova-vaga-prazo-erro" : undefined}
                aria-invalid={erroPrazo ? true : undefined}
              />
            </span>
            {erroPrazo ? (
              <p id="nova-vaga-prazo-erro" className="mb-field__mensagem" role="alert">
                {erroPrazo}
              </p>
            ) : null}
          </label>
        </div>
        {/* #954: onde a pessoa trabalha, a senioridade e os requisitos. A
            cidade só é pedida quando o modelo é presencial ou híbrido — em
            remoto ela não significa nada, e a API não a exige. */}
        <div style={linha}>
          <Select
            rotulo={texto("contratacao.nova.campoModelo")}
            vazio={texto("contratacao.nova.escolhaModelo")}
            value={modeloTrabalho}
            onChange={(e) => {
              setModeloTrabalho(e.target.value);
              setErroCidade("");
            }}
            opcoes={MODELOS.map((m) => ({ valor: m.valor, rotulo: texto(m.rotulo) }))}
          />
          <Select
            rotulo={texto("contratacao.nova.campoSenioridade")}
            vazio={texto("contratacao.nova.escolhaSenioridade")}
            value={senioridade}
            onChange={(e) => setSenioridade(e.target.value)}
            opcoes={SENIORIDADES.map((s) => ({ valor: s.valor, rotulo: texto(s.rotulo) }))}
          />
        </div>
        {precisaCidade ? (
          <Field
            rotulo={texto("contratacao.nova.campoCidade")}
            value={cidade}
            onChange={(e) => setCidade(e.target.value)}
            erro={erroCidade || undefined}
            obrigatorio
          />
        ) : null}
        <Field
          rotulo={texto("contratacao.nova.campoRequisitos")}
          dica={texto("contratacao.nova.requisitosDica")}
          value={requisitos}
          onChange={(e) => setRequisitos(e.target.value)}
          erro={erroRequisitos || undefined}
          multilinha
        />
        <div style={linha}>
          <Select
            rotulo={texto("contratacao.nova.campoUrgencia")}
            value={urgencia}
            onChange={(e) => setUrgencia(e.target.value as UrgenciaDaVaga)}
            opcoes={URGENCIAS.map((u) => ({ valor: u.chave, rotulo: texto(u.rotulo) }))}
          />
          {/* Moeda é escolha, não texto livre: a lista é curta e é o que a
              vaga usa de verdade (a sugestão do país sempre está nela). */}
          <Select
            rotulo={texto("contratacao.nova.campoMoeda")}
            vazio={texto("contratacao.nova.escolhaMoeda")}
            value={moeda}
            onChange={(e) => {
              setMoeda(e.target.value);
              setErroMoeda("");
            }}
            erro={erroMoeda || undefined}
            opcoes={MOEDAS.map((codigo) => ({ valor: codigo, rotulo: codigo }))}
          />
        </div>
        {/* Remuneração é uma linha só: o valor, o teto opcional e o período
            ficam juntos porque é assim que a faixa se lê ("R$ 5.000–7.000 por
            mês"); separar o período numa linha própria deixava um campo sozinho
            no fim do formulário. */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <Field
            rotulo={texto("contratacao.nova.campoRemuneracaoMin")}
            dica={texto("contratacao.nova.remuneracaoDica")}
            value={remuneracaoMin}
            onChange={(e) => setRemuneracaoMin(e.target.value)}
            inputMode="numeric"
            erro={erroRemuneracao || undefined}
          />
          <Field
            rotulo={texto("contratacao.nova.campoRemuneracaoMax")}
            dica={texto("contratacao.nova.remuneracaoDica")}
            value={remuneracaoMax}
            onChange={(e) => setRemuneracaoMax(e.target.value)}
            inputMode="numeric"
            erro={erroRemuneracao || undefined}
          />
          <Select
            rotulo={texto("contratacao.nova.campoPeriodo")}
            vazio={texto("contratacao.nova.escolhaPeriodo")}
            value={periodo}
            onChange={(e) => {
              setPeriodo(e.target.value);
              setErroPeriodo("");
            }}
            erro={erroPeriodo || undefined}
            opcoes={PERIODOS.map((p) => ({ valor: p.valor, rotulo: texto(p.rotulo) }))}
          />
        </div>
        {erro ? (
          <span role="alert" style={{ fontSize: 12.5, color: "var(--mb-danger, #d13b3b)" }}>
            {erro}
          </span>
        ) : null}
      </form>
    </Modal>
  );
}

/** Só os dígitos, como número. Campo vazio devolve `undefined`, não zero. */
function somenteNumero(digitado: string): number | undefined {
  const numeros = digitado.replace(/\D/g, "");
  return numeros === "" ? undefined : Number(numeros);
}

/**
 * `dd/mm/aaaa` → `aaaa-mm-dd` (o que a API grava). Devolve `undefined` quando a
 * data não existe: 31/02 vira erro na tela, não 03/03 no banco.
 */
function paraIso(digitado: string): string | undefined {
  const numeros = digitado.replace(/\D/g, "");
  if (numeros.length !== 8) return undefined;
  const dia = Number(numeros.slice(0, 2));
  const mes = Number(numeros.slice(2, 4));
  const ano = Number(numeros.slice(4));
  const data = new Date(ano, mes - 1, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return undefined;
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}
