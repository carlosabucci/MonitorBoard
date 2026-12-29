import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { Button, CabecalhoPagina, Card, FaiscaSerie, IconButton, Menu, Segmentado } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";
import { EditProfileModal } from "./edit-profile-modal";
import { ChangePasswordModal, type TrocaDeSenha } from "./change-password-modal";
import { TwoFactorModal } from "./two-factor-modal";
import { SessionsModal, type SessaoAtiva } from "./sessions-modal";
import { DeleteAccountModal } from "./delete-account-modal";

type CanalIntegracao = {
  id: string;
  nome: string;
  /** Preço do canal, como o mockup mostra à direita: "grátis", "R$ 240/mês". */
  preco: string;
  conectado: boolean;
  descricao?: string;
  /** Rodapé do popover: "Conectado como carlosabucci". */
  conta?: string;
  metricas?: { rotulo: string; valor: string }[];
};

type ChaveDaSecao = "conta" | "seguranca" | "notificacoes" | "aparencia" | "privacidade" | "integracoes" | "sobre";

/**
 * Preferências — a tela de configurações refeita com os primitivos do kit.
 *
 * A tela antiga espalhava seis abas no topo (conta, segurança, notificações,
 * aparência, privacidade, integrações) e cada aba era uma pilha de linhas
 * soltas. Agora a lista de seções fica à esquerda, sempre visível, e a seção
 * aberta ocupa o painel da direita.
 *
 * Nada foi removido: as seis seções continuam existindo, com os mesmos campos.
 * Os valores vêm por prop; a ligação com a API entra na #286.
 */

export type SecaoPreferencias = "conta" | "seguranca" | "notificacoes" | "aparencia" | "privacidade" | "integracoes";

export type Tema = "claro" | "escuro" | "automatico";
export type Densidade = "confortavel" | "compacta";
export type Idioma = "pt" | "en" | "es";

export type Integracao = {
  id: string;
  nome: string;
  descricao: string;
  conectado: boolean;
};

/** O que a tela manda quando a pessoa clica em Salvar. */
export type PreferenciasSalvas = {
  tema: Tema;
  densidade: Densidade;
  idioma: Idioma;
  notificacoes: { push: boolean; email: boolean; tarefas: boolean; equipe: boolean; comunicados: boolean };
  compartilharDados: boolean;
  analytics: boolean;
};

/** O que a tela precisa saber do verificador de atualização (o `useUpdater`). */
export type EstadoAtualizacao = {
  verificando?: boolean;
  instalando?: boolean;
  disponivel?: boolean;
  /** Já verificou ao menos uma vez: é o que permite dizer "está na versão mais recente". */
  verificado?: boolean;
  novaVersao?: string | null;
  erro?: string | null;
};

export type PreferenciasProps = {
  nome?: string;
  email?: string;
  cargo?: string;
  area?: string;
  tema?: Tema;
  densidade?: Densidade;
  idioma?: Idioma;
  doisFatores?: boolean;
  sessoes?: number;
  notificacoes?: { push: boolean; email: boolean; tarefas: boolean; equipe: boolean; comunicados: boolean };
  compartilharDados?: boolean;
  analytics?: boolean;
  integracoes?: Integracao[];
  /** Recebe o estado atual da tela; pode ser async (a tela mostra "Salvando"). */
  aoSalvar?: (preferencias: PreferenciasSalvas) => void | Promise<void>;
  aoExportar?: () => void;
  /** Sair da conta: quem usa passa o logout de verdade. Sem isso o item não faz nada. */
  aoSair?: () => void;
  /** Versão instalada do app. */
  versao?: string | null;
  atualizacao?: EstadoAtualizacao;
  /** Sem os dois handlers, o cartão "Sobre o app" não aparece. */
  aoVerificarAtualizacao?: () => void;
  aoInstalarAtualizacao?: () => void;
  /** Foto do perfil já salva (data URL). Sem `aoTrocarFoto`, os botões de foto não aparecem. */
  foto?: string | null;
  /** Recebe a nova foto como data URL, ou `null` ao remover. */
  aoTrocarFoto?: (url: string | null) => void;
  /** Salvar o perfil de verdade. Sem isso, o botão "Editar" não abre nada. */
  aoSalvarPerfil?: (perfil: { nome: string; departamento: string }) => void | Promise<void>;
  /** Trocar a senha. Sem isso, o botão "Alterar" fica desligado. */
  aoAlterarSenha?: (dados: TrocaDeSenha) => void | Promise<void>;
  /** 2FA: pedir o QR, ativar e desativar. Sem isso, "Gerenciar" fica desligado. */
  aoIniciar2FA?: () => Promise<{ qrCode: string }>;
  aoAtivar2FA?: (codigo: string) => Promise<void>;
  aoDesativar2FA?: (codigo: string) => Promise<void>;
  /** Sessões ativas. Sem os três, o botão "Encerrar" fica desligado. */
  aoCarregarSessoes?: () => Promise<SessaoAtiva[]>;
  aoEncerrarSessao?: (id: string) => Promise<void>;
  aoEncerrarTodasSessoes?: () => Promise<void>;
  /** IPs confiáveis e integrações ainda não têm backend: sem handler, os botões ficam desligados. */
  aoGerenciarIps?: () => void;
  aoGerenciarIntegracao?: (id: string) => void;
  /** Excluir a conta de verdade. Sem isso, o botão fica desligado. */
  aoExcluirConta?: () => Promise<void>;
};

/**
 * Canais da tela de Integrações, na ordem e com os valores do mockup. Sem API
 * de integrações, são conteúdo de demonstração, com o rótulo na faixa.
 */
const CANAIS_DEMO: CanalIntegracao[] = [
  {
    id: "github",
    nome: "GitHub",
    preco: "grátis",
    conectado: true,
    descricao:
      "Os repositórios do MonitorBoard ficam ligados aos projetos: PRs, issues e revisões entram sozinhos na linha do tempo.",
    conta: "Conectado como carlosabucci",
    metricas: [
      { rotulo: "PRs", valor: "24" },
      { rotulo: "Issues", valor: "18" },
      { rotulo: "Revisões", valor: "9" },
      { rotulo: "Cobertura", valor: "82%" },
    ],
  },
  { id: "figma", nome: "Figma", preco: "R$ 240/mês", conectado: true, conta: "Conectado como carlosabucci" },
  { id: "slack", nome: "Slack", preco: "grátis", conectado: true, conta: "Conectado como carlosabucci" },
  { id: "render", nome: "Render", preco: "R$ 1.240/mês", conectado: false },
];

const CHAVE_TEMA: Record<Tema, ChaveSemVariaveis> = {
  claro: "preferencias.tema.claro",
  escuro: "preferencias.tema.escuro",
  automatico: "preferencias.tema.automatico",
};

const CHAVE_DENSIDADE: Record<Densidade, ChaveSemVariaveis> = {
  confortavel: "preferencias.densidade.confortavel",
  compacta: "preferencias.densidade.compacta",
};

const CHAVE_IDIOMA: Record<Idioma, ChaveSemVariaveis> = {
  pt: "preferencias.idioma.pt",
  en: "preferencias.idioma.en",
  es: "preferencias.idioma.es",
};

function IconeTresPontos() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

function Interruptor({ ligado, aoMudar, rotulo }: { ligado: boolean; aoMudar: () => void; rotulo: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      onClick={aoMudar}
      style={{
        width: 34,
        height: 20,
        borderRadius: 999,
        border: "1px solid var(--mb-border)",
        background: ligado ? "var(--mb-accent)" : "rgba(128,128,128,0.22)",
        padding: 0,
        cursor: "pointer",
        position: "relative",
        flex: "0 0 auto",
        transition: "background 120ms ease",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: ligado ? 16 : 2,
          width: 14,
          height: 14,
          borderRadius: 999,
          background: "#fff",
          boxShadow: "0 1px 2px rgba(0,0,0,0.25)",
          transition: "left 120ms ease",
        }}
      />
    </button>
  );
}

/** Iniciais de quem ainda não tem foto: duas letras, no máximo. */
function iniciais(nome: string) {
  return nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? "")
    .join("");
}

/** Caixa de texto do formulário da conta: largura fixa, como no mockup. */
const IconeSalvar = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5.4 4.6h10.4l3.6 3.6v11.2a1.6 1.6 0 0 1-1.6 1.6H5.4a1.6 1.6 0 0 1-1.6-1.6V6.2a1.6 1.6 0 0 1 1.6-1.6Z" />
    <path d="M8.4 4.6v4.8h6.4V4.6M8.4 20.4v-5.2h7.2v5.2" />
  </svg>
);

function Campo({ valor, aoMudar, tipo = "text" }: { valor: string; aoMudar: (v: string) => void; tipo?: string }) {
  return (
    <input
      type={tipo}
      value={valor}
      onChange={(e) => aoMudar(e.target.value)}
      style={{
        width: 260,
        height: 32,
        padding: "0 10px",
        borderRadius: 8,
        border: "1px solid var(--p-linha, var(--mb-border))",
        background: "var(--p-painel, var(--mb-surface))",
        color: "var(--mb-text)",
        fontSize: 13,
        fontFamily: "inherit",
      }}
    />
  );
}

function Linha({
  titulo,
  descricao,
  direita,
  colunaFixa = false,
}: {
  titulo: string;
  descricao?: string;
  direita?: ReactNode;
  /** Formulário da conta: o controle fica numa coluna fixa, como no mockup. */
  colunaFixa?: boolean;
}) {
  return (
    <div
      style={{
        display: colunaFixa ? "grid" : "flex",
        gridTemplateColumns: colunaFixa ? "260px 260px" : undefined,
        justifyItems: colunaFixa ? "start" : undefined,
        alignItems: "center",
        justifyContent: colunaFixa ? "start" : "space-between",
        gap: 16,
        padding: "12px 0",
        borderTop: "1px solid var(--mb-border)",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500 }}>{titulo}</div>
        {descricao ? (
          <div style={{ marginTop: 2, fontSize: 12, color: "var(--mb-text-3)", lineHeight: 1.45 }}>{descricao}</div>
        ) : null}
      </div>
      {direita}
    </div>
  );
}

/** Ícone do canal no popover: traço do mockup para GitHub, inicial para o resto. */
function IconeCanal({ nome }: { nome: string }) {
  if (nome === "GitHub") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
        <circle cx="6" cy="5" r="2.2" />
        <circle cx="6" cy="19" r="2.2" />
        <circle cx="18" cy="9" r="2.2" />
        <path d="M6 7.2v9.6" />
        <path d="M18 11.4c0 4-3.6 3.4-5.6 5" />
      </svg>
    );
  }
  return <span style={{ fontSize: 13, fontWeight: 700 }}>{nome.slice(0, 1)}</span>;
}

function Etiqueta({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        padding: "2px 8px",
        borderRadius: 999,
        border: "1px solid var(--mb-border)",
        fontSize: 11.5,
        color: "var(--mb-text-2)",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

export function SettingsPage({
  nome = "Ana Ribeiro",
  email = "ana.ribeiro@example.com",
  cargo = "Fundadora",
  area = "Produto",
  tema: temaInicial = "claro",
  densidade: densidadeInicial = "confortavel",
  idioma: idiomaInicial = "pt",
  doisFatores = true,
  sessoes = 3,
  notificacoes: notificacoesIniciais = { push: true, email: true, tarefas: true, equipe: false, comunicados: true },
  compartilharDados: compartilharInicial = false,
  analytics: analyticsInicial = true,
  integracoes = CANAIS_DEMO.map((c) => ({ id: c.id, nome: c.nome, descricao: c.descricao ?? "", conectado: c.conectado })),
  aoSalvar,
  aoExportar,
  aoSair,
  foto = null,
  aoTrocarFoto,
  versao = null,
  atualizacao,
  aoVerificarAtualizacao,
  aoInstalarAtualizacao,
  aoSalvarPerfil,
  aoAlterarSenha,
  aoIniciar2FA,
  aoAtivar2FA,
  aoDesativar2FA,
  aoCarregarSessoes,
  aoEncerrarSessao,
  aoEncerrarTodasSessoes,
  aoGerenciarIps,
  aoGerenciarIntegracao,
  aoExcluirConta,
}: PreferenciasProps) {
  const [tema, setTema] = useState<Tema>(temaInicial);
  const [densidade, setDensidade] = useState<Densidade>(densidadeInicial);
  const [idioma, setIdioma] = useState<Idioma>(idiomaInicial);
  const arquivoRef = useRef<HTMLInputElement>(null);
  // Formulário da conta: edita em memória e salva no botão da barra, como o mockup.
  const [formConta, setFormConta] = useState({ nome, email, cargo });
  const [inicioSemana, setInicioSemana] = useState("segunda");
  const [notificacoes, setNotificacoes] = useState(notificacoesIniciais);
  const [compartilhar, setCompartilhar] = useState(compartilharInicial);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  /**
   * Seção aberta na coluna da esquerda, como na referência: são sete grupos de
   * preferência, e mostrar todos de uma vez deixa a tela com quatro rolagens.
   */
  const [secao, setSecao] = useState<ChaveDaSecao>("conta");
  const SECOES: { chave: ChaveDaSecao; rotulo: string }[] = [
    { chave: "conta", rotulo: texto("preferencias.secao.conta") },
    { chave: "seguranca", rotulo: texto("preferencias.secao.seguranca") },
    { chave: "notificacoes", rotulo: texto("preferencias.secao.notificacoes") },
    { chave: "aparencia", rotulo: texto("preferencias.secao.aparencia") },
    { chave: "privacidade", rotulo: texto("preferencias.secao.privacidade") },
    { chave: "integracoes", rotulo: texto("preferencias.secao.integracoes") },
    { chave: "sobre", rotulo: "Sobre o app" },
  ];
  /**
   * O aviso de "salvo" some sozinho depois de 2 s. O timer precisa de id para
   * ser cancelado: sem isso ele dispara depois de a tela desmontar (no teste,
   * depois de o jsdom sumir) e o callback roda no vazio — o Vitest marca erro
   * não tratado e o job do app fica vermelho sem teste nenhum ter falhado (#469).
   */
  const timerDoSalvo = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerDoSalvo.current !== null) window.clearTimeout(timerDoSalvo.current);
    },
    []
  );
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState(analyticsInicial);

  const [editandoPerfil, setEditandoPerfil] = useState(false);
  // Integrações: o mockup abre com o GitHub aberto e o resto fechado.
  const [canais] = useState<CanalIntegracao[]>(() => {
    // Os canais do mockup sempre aparecem; o que vier da API entra por cima
    // (mesmo nome) ou no fim, para uma integração real não sumir da tela.
    const lista = CANAIS_DEMO.map((c) => ({ ...c }));
    for (const i of integracoes) {
      const igual = lista.find((c) => c.nome === i.nome);
      if (igual) {
        igual.conectado = i.conectado;
        if (i.descricao) igual.descricao = i.descricao;
      } else {
        lista.push({ id: i.id, nome: i.nome, preco: "grátis", conectado: i.conectado, descricao: i.descricao });
      }
    }
    return lista;
  });
  const [canalAberto, setCanalAberto] = useState<string | null>(canais.find((c) => c.conectado)?.id ?? null);
  const [inscreverCanais, setInscreverCanais] = useState(true);
  const [acessoEscrita, setAcessoEscrita] = useState(true);
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  const [mexendo2FA, setMexendo2FA] = useState(false);
  const [vendoSessoes, setVendoSessoes] = useState(false);
  const [excluindoConta, setExcluindoConta] = useState(false);
  const [doisFatoresAtivo, setDoisFatoresAtivo] = useState(doisFatores);

  const alternar = (chave: keyof typeof notificacoes) => setNotificacoes((n) => ({ ...n, [chave]: !n[chave] }));

  function escolherFoto(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    if (!arquivo || !aoTrocarFoto) return;
    const leitor = new FileReader();
    leitor.onload = (ev) => aoTrocarFoto(typeof ev.target?.result === "string" ? ev.target.result : null);
    leitor.readAsDataURL(arquivo);
    e.target.value = "";
  }

  async function salvar() {
    if (!aoSalvar) return;
    setSalvando(true);
    setErroSalvar(null);
    try {
      await aoSalvar({ tema, densidade, idioma, notificacoes, compartilharDados: compartilhar, analytics });
      setSalvo(true);
      if (timerDoSalvo.current !== null) window.clearTimeout(timerDoSalvo.current);
      timerDoSalvo.current = window.setTimeout(() => setSalvo(false), 2000);
    } catch (e) {
      setErroSalvar(e instanceof Error && e.message ? e.message : "Não foi possível salvar as preferências.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      {aoExcluirConta ? (
        <DeleteAccountModal
          aberto={excluindoConta}
          aoFechar={() => setExcluindoConta(false)}
          aoExcluirConta={aoExcluirConta}
        />
      ) : null}
      {aoCarregarSessoes && aoEncerrarSessao && aoEncerrarTodasSessoes ? (
        <SessionsModal
          aberto={vendoSessoes}
          aoFechar={() => setVendoSessoes(false)}
          aoCarregar={aoCarregarSessoes}
          aoEncerrar={aoEncerrarSessao}
          aoEncerrarTodas={aoEncerrarTodasSessoes}
        />
      ) : null}
      {aoIniciar2FA && aoAtivar2FA && aoDesativar2FA ? (
        <TwoFactorModal
          aberto={mexendo2FA}
          aoFechar={() => setMexendo2FA(false)}
          ativo={doisFatoresAtivo}
          aoIniciar={aoIniciar2FA}
          aoAtivar={aoAtivar2FA}
          aoDesativar={aoDesativar2FA}
          aoMudar={setDoisFatoresAtivo}
        />
      ) : null}
      {aoSalvarPerfil ? (
        <EditProfileModal
          aberto={editandoPerfil}
          aoFechar={() => setEditandoPerfil(false)}
          nome={nome}
          departamento={area}
          email={email}
          aoSalvar={aoSalvarPerfil}
        />
      ) : null}
      {aoAlterarSenha ? (
        <ChangePasswordModal
          aberto={trocandoSenha}
          aoFechar={() => setTrocandoSenha(false)}
          aoAlterarSenha={aoAlterarSenha}
        />
      ) : null}
      <CabecalhoPagina
        titulo={texto("preferencias.titulo")}
        subtitulo={SECOES.find((s) => s.chave === secao)?.rotulo ?? texto("preferencias.resumo")}
        acoes={
          <Menu
            rotulo={texto("preferencias.acoes")}
            itens={[
              { rotulo: texto("preferencias.exportar"), onSelect: aoExportar ?? (() => undefined) },
              { rotulo: texto("preferencias.sair"), onSelect: aoSair ?? (() => undefined) },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("preferencias.acoes")} icone={<IconeTresPontos />} />}
          />
        }
      />

      {erroSalvar ? (
        <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
          {erroSalvar}
        </p>
      ) : null}

      {/* Barra da referência: o que se está editando à esquerda, a ação de
          salvar à direita, colada no formulário. */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 14px",
          border: "1px solid var(--mb-border)",
          borderRadius: 10,
          background: "var(--p-painel, var(--mb-surface))",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 500 }}>{texto("preferencias.barra")}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
          <button
            type="button"
            onClick={() => setFormConta({ nome, email, cargo })}
            style={{ border: 0, background: "transparent", padding: 0, fontSize: 13, color: "var(--mb-text-2)", cursor: "pointer" }}
          >
            {texto("preferencias.descartar")}
          </button>
          <Button variante="primaria" icone={<IconeSalvar />} onClick={() => void salvar()} carregando={salvando}>
            {salvo ? texto("preferencias.salvo") : texto("preferencias.salvarAlteracoes")}
          </Button>
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "196px minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        {/*
          Coluna de seções, como na referência: item de 30px, raio 8, a seção
          aberta em cinza claro. Sem ícone por seção por enquanto — os da
          referência são desenho, não informação.
        */}
        <nav aria-label={texto("preferencias.titulo")} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {SECOES.map((item) => {
            const ativa = secao === item.chave;
            return (
              <button
                key={item.chave}
                type="button"
                aria-current={ativa ? "page" : undefined}
                onClick={() => setSecao(item.chave)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  height: 30,
                  padding: "0 10px",
                  border: 0,
                  borderRadius: 8,
                  background: ativa ? "var(--p-inset, var(--mb-surface-2))" : "transparent",
                  color: ativa ? "var(--p-texto, var(--mb-text))" : "var(--p-suave, var(--mb-text-2))",
                  fontWeight: ativa ? 500 : 400,
                  fontSize: 13.5,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                {item.rotulo}
              </button>
            );
          })}
        </nav>

        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        {secao === "conta" && (
          <Card titulo={texto("preferencias.secao.conta")} subtitulo={texto("preferencias.conta.nota")}>
            <Linha
              colunaFixa
              titulo="Foto do perfil"
              descricao="aparece no seu perfil"
              direita={
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 999,
                      background: "rgba(128,128,128,0.16)",
                      color: "var(--mb-text-2)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 13,
                      fontWeight: 600,
                      flex: "0 0 auto",
                      overflow: "hidden",
                    }}
                    aria-hidden="true"
                  >
                    {foto ? <img src={foto} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciais(nome)}
                  </span>
                  {aoTrocarFoto ? (
                    <>
                      <input
                        ref={arquivoRef}
                        type="file"
                        accept="image/*"
                        aria-label="Escolher foto do perfil"
                        style={{ display: "none" }}
                        onChange={escolherFoto}
                      />
                      <Button tamanho="sm" variante="secundaria" onClick={() => arquivoRef.current?.click()}>
                        {foto ? "Trocar foto" : "Adicionar foto"}
                      </Button>
                      {foto ? (
                        <Button tamanho="sm" variante="fantasma" onClick={() => aoTrocarFoto(null)}>
                          Remover foto
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                  <Button
                    tamanho="sm"
                    variante="secundaria"
                    onClick={aoSalvarPerfil ? () => setEditandoPerfil(true) : undefined}
                    disabled={!aoSalvarPerfil}
                  >
                    {texto("preferencias.conta.editar")}
                  </Button>
                </div>
              }
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.nome")}
              descricao={texto("preferencias.conta.nomeNota")}
              direita={<Campo valor={formConta.nome} aoMudar={(v) => setFormConta((f) => ({ ...f, nome: v }))} />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.email")}
              descricao={texto("preferencias.conta.emailNota")}
              direita={<Campo valor={formConta.email} aoMudar={(v) => setFormConta((f) => ({ ...f, email: v }))} tipo="email" />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.cargo")}
              descricao={texto("preferencias.conta.cargoNota")}
              direita={<Campo valor={formConta.cargo} aoMudar={(v) => setFormConta((f) => ({ ...f, cargo: v }))} />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.idioma")}
              descricao={texto("preferencias.conta.idiomaNota")}
              direita={
                <Segmentado
                  rotulo={texto("preferencias.conta.idioma")}
                  valor={idioma}
                  aoMudar={(v) => setIdioma(v as Idioma)}
                  opcoes={[
                    { valor: "pt", rotulo: "PT" },
                    { valor: "en", rotulo: "EN" },
                    { valor: "es", rotulo: "ES" },
                  ]}
                />
              }
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.fuso")}
              descricao={texto("preferencias.conta.fusoNota")}
              direita={<Campo valor="America/Sao_Paulo (GMT-3)" aoMudar={() => undefined} />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.semana")}
              descricao={texto("preferencias.conta.semanaNota")}
              direita={
                <Segmentado
                  rotulo={texto("preferencias.conta.semana")}
                  valor={inicioSemana}
                  aoMudar={setInicioSemana}
                  opcoes={[
                    { valor: "segunda", rotulo: texto("preferencias.conta.segunda") },
                    { valor: "domingo", rotulo: texto("preferencias.conta.domingo") },
                  ]}
                />
              }
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.formatoData")}
              descricao={texto("preferencias.conta.formatoDataNota")}
              direita={<Campo valor="28 dez 2026" aoMudar={() => undefined} />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.zonaPerigo")}
              descricao={texto("preferencias.conta.zonaPerigoNota")}
              direita={
                <Button tamanho="sm" variante="secundaria" onClick={aoSair ?? (() => undefined)}>
                  {texto("preferencias.conta.sairTodos")}
                </Button>
              }
            />
          </Card>
        )}

        {secao === "seguranca" && (
          <Card titulo={texto("preferencias.secao.seguranca")} subtitulo={texto("preferencias.seguranca.nota")}>
            <Linha
              titulo={texto("preferencias.seguranca.doisFatores")}
              descricao={texto("preferencias.seguranca.doisFatoresNota")}
              direita={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Etiqueta>{doisFatoresAtivo ? texto("preferencias.ativo") : texto("preferencias.inativo")}</Etiqueta>
                  <Button
                    tamanho="sm"
                    variante="secundaria"
                    onClick={aoIniciar2FA && aoAtivar2FA && aoDesativar2FA ? () => setMexendo2FA(true) : undefined}
                    disabled={!(aoIniciar2FA && aoAtivar2FA && aoDesativar2FA)}
                  >
                    {texto("preferencias.gerenciar")}
                  </Button>
                </span>
              }
            />
            <Linha
              titulo={texto("preferencias.seguranca.sessoes")}
              descricao={texto("preferencias.seguranca.sessoesNota", "pt", { n: sessoes })}
              direita={
                <Button
                  tamanho="sm"
                  variante="secundaria"
                  onClick={aoCarregarSessoes && aoEncerrarSessao && aoEncerrarTodasSessoes ? () => setVendoSessoes(true) : undefined}
                  disabled={!(aoCarregarSessoes && aoEncerrarSessao && aoEncerrarTodasSessoes)}
                >
                  {texto("preferencias.seguranca.encerrar")}
                </Button>
              }
            />
            <Linha
              titulo={texto("preferencias.seguranca.alertas")}
              descricao={texto("preferencias.seguranca.alertasNota")}
              direita={<Etiqueta>{texto("preferencias.ativo")}</Etiqueta>}
            />
            <Linha
              titulo={texto("preferencias.seguranca.ips")}
              descricao={texto("preferencias.seguranca.ipsNota")}
              direita={
                <Button
                  tamanho="sm"
                  variante="secundaria"
                  disabled={!aoGerenciarIps}
                  onClick={aoGerenciarIps}
                  title={aoGerenciarIps ? undefined : "Sem backend ainda: a lista de IPs confiáveis não é salva em lugar nenhum."}
                >
                  {texto("preferencias.gerenciar")}
                </Button>
              }
            />
            <Linha
              titulo={texto("preferencias.conta.senha")}
              descricao={texto("preferencias.conta.senhaNota")}
              direita={
                <Button
                  tamanho="sm"
                  variante="secundaria"
                  onClick={aoAlterarSenha ? () => setTrocandoSenha(true) : undefined}
                  disabled={!aoAlterarSenha}
                >
                  {texto("preferencias.conta.alterar")}
                </Button>
              }
            />
            <Linha
              titulo={texto("preferencias.conta.excluir")}
              descricao={texto("preferencias.conta.excluirNota")}
              direita={
                <Button
                  tamanho="sm"
                  variante="secundaria"
                  onClick={aoExcluirConta ? () => setExcluindoConta(true) : undefined}
                  disabled={!aoExcluirConta}
                >
                  {texto("preferencias.conta.excluirAcao")}
                </Button>
              }
            />
          </Card>
        )}

        {secao === "notificacoes" && (
          <Card titulo={texto("preferencias.secao.notificacoes")} subtitulo={texto("preferencias.notificacoes.nota")}>
            <Linha
              titulo={texto("preferencias.notificacoes.push")}
              descricao={texto("preferencias.notificacoes.pushNota")}
              direita={<Interruptor ligado={notificacoes.push} aoMudar={() => alternar("push")} rotulo={texto("preferencias.notificacoes.push")} />}
            />
            <Linha
              titulo={texto("preferencias.notificacoes.email")}
              descricao={texto("preferencias.notificacoes.emailNota")}
              direita={<Interruptor ligado={notificacoes.email} aoMudar={() => alternar("email")} rotulo={texto("preferencias.notificacoes.email")} />}
            />
            <Linha
              titulo={texto("preferencias.notificacoes.tarefas")}
              descricao={texto("preferencias.notificacoes.tarefasNota")}
              direita={<Interruptor ligado={notificacoes.tarefas} aoMudar={() => alternar("tarefas")} rotulo={texto("preferencias.notificacoes.tarefas")} />}
            />
            <Linha
              titulo={texto("preferencias.notificacoes.equipe")}
              descricao={texto("preferencias.notificacoes.equipeNota")}
              direita={<Interruptor ligado={notificacoes.equipe} aoMudar={() => alternar("equipe")} rotulo={texto("preferencias.notificacoes.equipe")} />}
            />
            <Linha
              titulo={texto("preferencias.notificacoes.comunicados")}
              descricao={texto("preferencias.notificacoes.comunicadosNota")}
              direita={
                <Interruptor
                  ligado={notificacoes.comunicados}
                  aoMudar={() => alternar("comunicados")}
                  rotulo={texto("preferencias.notificacoes.comunicados")}
                />
              }
            />
          </Card>
        )}

        {secao === "aparencia" && (
          <Card titulo={texto("preferencias.secao.aparencia")} subtitulo={texto("preferencias.aparencia.nota")}>
            <Linha
              titulo={texto("preferencias.aparencia.tema")}
              descricao={texto("preferencias.aparencia.temaNota")}
              direita={
                <span style={{ display: "inline-flex", gap: 6 }}>
                  {(["claro", "escuro", "automatico"] as Tema[]).map((t) => (
                    <Button key={t} tamanho="sm" variante={tema === t ? "primaria" : "secundaria"} onClick={() => setTema(t)}>
                      {texto(CHAVE_TEMA[t])}
                    </Button>
                  ))}
                </span>
              }
            />
            <Linha
              titulo={texto("preferencias.aparencia.densidade")}
              descricao={texto("preferencias.aparencia.densidadeNota")}
              direita={
                <span style={{ display: "inline-flex", gap: 6 }}>
                  {(["confortavel", "compacta"] as Densidade[]).map((d) => (
                    <Button key={d} tamanho="sm" variante={densidade === d ? "primaria" : "secundaria"} onClick={() => setDensidade(d)}>
                      {texto(CHAVE_DENSIDADE[d])}
                    </Button>
                  ))}
                </span>
              }
            />
            <Linha
              titulo={texto("preferencias.aparencia.idioma")}
              descricao={texto("preferencias.aparencia.idiomaNota")}
              direita={
                <span style={{ display: "inline-flex", gap: 6 }}>
                  {(["pt", "en", "es"] as Idioma[]).map((i) => (
                    <Button key={i} tamanho="sm" variante={idioma === i ? "primaria" : "secundaria"} onClick={() => setIdioma(i)}>
                      {texto(CHAVE_IDIOMA[i])}
                    </Button>
                  ))}
                </span>
              }
            />
            <Linha
              titulo={texto("preferencias.aparencia.papel")}
              descricao={texto("preferencias.aparencia.papelNota")}
              direita={
                <Button tamanho="sm" variante="secundaria">
                  {texto("preferencias.aparencia.escolher")}
                </Button>
              }
            />
          </Card>
        )}

        {secao === "privacidade" && (
          <Card titulo={texto("preferencias.secao.privacidade")} subtitulo={texto("preferencias.privacidade.nota")}>
            <Linha
              titulo={texto("preferencias.privacidade.compartilhar")}
              descricao={texto("preferencias.privacidade.compartilharNota")}
              direita={<Interruptor ligado={compartilhar} aoMudar={() => setCompartilhar((v) => !v)} rotulo={texto("preferencias.privacidade.compartilhar")} />}
            />
            <Linha
              titulo={texto("preferencias.privacidade.analytics")}
              descricao={texto("preferencias.privacidade.analyticsNota")}
              direita={<Interruptor ligado={analytics} aoMudar={() => setAnalytics((v) => !v)} rotulo={texto("preferencias.privacidade.analytics")} />}
            />
            <Linha
              titulo={texto("preferencias.privacidade.exportar")}
              descricao={texto("preferencias.privacidade.exportarNota")}
              direita={
                <Button tamanho="sm" variante="secundaria" onClick={aoExportar ?? (() => undefined)}>
                  {texto("preferencias.privacidade.exportarAcao")}
                </Button>
              }
            />
            <Linha titulo={texto("preferencias.privacidade.lgpd")} descricao={texto("preferencias.privacidade.lgpdNota")} />
          </Card>
        )}

        {secao === "integracoes" && (
          <Card titulo={texto("preferencias.secao.integracoes")} subtitulo={texto("preferencias.integracoes.nota")}>
            <Linha
              titulo="Inscrever novos canais automaticamente"
              descricao="quando um canal novo for conectado"
              direita={<Interruptor ligado={inscreverCanais} aoMudar={() => setInscreverCanais((v) => !v)} rotulo="Inscrever novos canais automaticamente" />}
            />
            <div style={{ borderTop: "1px solid var(--mb-border)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
              {canais.map((canal) => {
                const aberto = canalAberto === canal.id;
                return (
                  <div key={canal.id} style={{ position: "relative" }}>
                    <button
                      type="button"
                      onClick={() => setCanalAberto(aberto ? null : canal.id)}
                      aria-expanded={aberto}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: aberto ? "1px solid var(--mb-border)" : "1px solid transparent",
                        background: aberto ? "var(--mb-surface-2, rgba(128,128,128,0.08))" : "transparent",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 999,
                          background: canal.conectado ? "var(--mb-accent)" : "var(--mb-text-3)",
                          flex: "0 0 auto",
                        }}
                        aria-hidden="true"
                      />
                      <span style={{ fontSize: 13.5, fontWeight: 500 }}>{canal.nome}</span>
                      <span style={{ marginLeft: "auto", fontSize: 12.5, color: "var(--mb-text-2)" }}>{canal.preco}</span>
                      <FaiscaSerie valores={[3, 3, 2, 4, 3, 5, 4]} />
                    </button>

                    {aberto ? (
                      <div
                        style={{
                          margin: "6px 0 10px 12px",
                          maxWidth: 372,
                          borderRadius: 12,
                          border: "1px solid var(--mb-border)",
                          background: "var(--mb-surface)",
                          boxShadow: "0 10px 26px rgba(0,0,0,0.10)",
                          overflow: "hidden",
                        }}
                      >
                        <div style={{ padding: "14px 16px 12px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 9,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                background: "rgba(128,128,128,0.12)",
                                color: "var(--mb-text-2)",
                              }}
                              aria-hidden="true"
                            >
                              <IconeCanal nome={canal.nome} />
                            </span>
                            <div>
                              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{canal.nome}</div>
                              <div style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{canal.conectado ? "Ativo" : "Desconectado"}</div>
                            </div>
                          </div>
                          {canal.descricao ? (
                            <div style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--mb-text-2)", marginTop: 10 }}>{canal.descricao}</div>
                          ) : null}
                          {canal.metricas ? (
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 18px", marginTop: 10 }}>
                              {canal.metricas.map((m) => (
                                <div key={m.rotulo} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--mb-text-2)" }}>
                                  {m.rotulo} <b style={{ color: "var(--mb-text)" }}>{m.valor}</b>
                                  <FaiscaSerie valores={[3, 2, 4, 3, 5, 4, 5]} />
                                </div>
                              ))}
                            </div>
                          ) : null}
                          <div style={{ borderTop: "1px solid var(--mb-border)", marginTop: 12, paddingTop: 10 }}>
                            <label style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 12.5 }}>
                              <Interruptor ligado={acessoEscrita} aoMudar={() => setAcessoEscrita((v) => !v)} rotulo="Acesso de leitura e escrita" />
                              Acesso de leitura e escrita
                            </label>
                          </div>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "10px 16px",
                            borderTop: "1px solid var(--mb-border)",
                            background: "var(--mb-surface-2, rgba(128,128,128,0.05))",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{canal.nome}</div>
                            <div style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>{canal.conta ?? "Não conectado"}</div>
                          </div>
                          <div style={{ marginLeft: "auto" }}>
                            <Button
                              tamanho="sm"
                              variante="secundaria"
                              disabled={!aoGerenciarIntegracao}
                              onClick={aoGerenciarIntegracao ? () => aoGerenciarIntegracao(canal.id) : undefined}
                              title={aoGerenciarIntegracao ? undefined : "Sem backend ainda: conectar integração não é salvo em lugar nenhum."}
                            >
                              {canal.conectado ? "Gerenciar" : "Conectar"}
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {secao === "aparencia" && (
          <Card titulo={texto("preferencias.secao.aparencia")} subtitulo={texto("preferencias.aparencia.nota")}>
            <Linha
              titulo={texto("preferencias.aparencia.tema")}
              descricao={texto("preferencias.aparencia.temaNota")}
              direita={
                <span style={{ display: "inline-flex", gap: 6 }}>
                  {(["claro", "escuro", "automatico"] as Tema[]).map((t) => (
                    <Button key={t} tamanho="sm" variante={tema === t ? "primaria" : "secundaria"} onClick={() => setTema(t)}>
                      {texto(CHAVE_TEMA[t])}
                    </Button>
                  ))}
                </span>
              }
            />
            <Linha
              titulo={texto("preferencias.aparencia.densidade")}
              descricao={texto("preferencias.aparencia.densidadeNota")}
              direita={
                <span style={{ display: "inline-flex", gap: 6 }}>
                  {(["confortavel", "compacta"] as Densidade[]).map((d) => (
                    <Button key={d} tamanho="sm" variante={densidade === d ? "primaria" : "secundaria"} onClick={() => setDensidade(d)}>
                      {texto(CHAVE_DENSIDADE[d])}
                    </Button>
                  ))}
                </span>
              }
            />
            <Linha
              titulo={texto("preferencias.aparencia.idioma")}
              descricao={texto("preferencias.aparencia.idiomaNota")}
              direita={
                <span style={{ display: "inline-flex", gap: 6 }}>
                  {(["pt", "en", "es"] as Idioma[]).map((i) => (
                    <Button key={i} tamanho="sm" variante={idioma === i ? "primaria" : "secundaria"} onClick={() => setIdioma(i)}>
                      {texto(CHAVE_IDIOMA[i])}
                    </Button>
                  ))}
                </span>
              }
            />
            <Linha
              titulo={texto("preferencias.aparencia.papel")}
              descricao={texto("preferencias.aparencia.papelNota")}
              direita={
                <Button tamanho="sm" variante="secundaria">
                  {texto("preferencias.aparencia.escolher")}
                </Button>
              }
            />
          </Card>
        )}

        {secao === "privacidade" && (
          <Card titulo={texto("preferencias.secao.privacidade")} subtitulo={texto("preferencias.privacidade.nota")}>
            <Linha
              titulo={texto("preferencias.privacidade.compartilhar")}
              descricao={texto("preferencias.privacidade.compartilharNota")}
              direita={<Interruptor ligado={compartilhar} aoMudar={() => setCompartilhar((v) => !v)} rotulo={texto("preferencias.privacidade.compartilhar")} />}
            />
            <Linha
              titulo={texto("preferencias.privacidade.analytics")}
              descricao={texto("preferencias.privacidade.analyticsNota")}
              direita={<Interruptor ligado={analytics} aoMudar={() => setAnalytics((v) => !v)} rotulo={texto("preferencias.privacidade.analytics")} />}
            />
            <Linha
              titulo={texto("preferencias.privacidade.exportar")}
              descricao={texto("preferencias.privacidade.exportarNota")}
              direita={
                <Button tamanho="sm" variante="secundaria" onClick={aoExportar ?? (() => undefined)}>
                  {texto("preferencias.privacidade.exportarAcao")}
                </Button>
              }
            />
            <Linha titulo={texto("preferencias.privacidade.lgpd")} descricao={texto("preferencias.privacidade.lgpdNota")} />
          </Card>
        )}

        {secao === "integracoes" && (
          <Card titulo={texto("preferencias.secao.integracoes")} subtitulo={texto("preferencias.integracoes.nota")}>
            {integracoes.map((i) => (
              <Linha
                key={i.id}
                titulo={i.nome}
                descricao={i.descricao}
                direita={
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--mb-text-2)" }}>
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 999,
                          background: i.conectado ? "var(--mb-accent)" : "var(--mb-text-3)",
                        }}
                        aria-hidden="true"
                      />
                      {i.conectado ? texto("preferencias.integracoes.conectado") : texto("preferencias.integracoes.desconectado")}
                    </span>
                    <Button
                      tamanho="sm"
                      variante="secundaria"
                      disabled={!aoGerenciarIntegracao}
                      onClick={aoGerenciarIntegracao ? () => aoGerenciarIntegracao(i.id) : undefined}
                      title={aoGerenciarIntegracao ? undefined : "Sem backend ainda: conectar integração não é salvo em lugar nenhum."}
                    >
                      {i.conectado ? texto("preferencias.integracoes.gerenciar") : texto("preferencias.integracoes.conectar")}
                    </Button>
                  </span>
                }
              />
            ))}
          </Card>
        )}

        {(aoVerificarAtualizacao || aoInstalarAtualizacao) && secao === "sobre" ? (
          <Card titulo="Sobre o app" subtitulo="Versão instalada e atualização">
            <Linha
              titulo="MonitorBoard"
              descricao={versao ? `Versão ${versao}` : "Versão não informada"}
              direita={
                atualizacao?.disponivel ? (
                  <Button tamanho="sm" variante="primaria" carregando={atualizacao.instalando} onClick={() => aoInstalarAtualizacao?.()}>
                    {atualizacao.instalando ? "Instalando" : `Instalar ${atualizacao.novaVersao ?? "atualização"}`}
                  </Button>
                ) : (
                  <Button tamanho="sm" variante="secundaria" carregando={atualizacao?.verificando} onClick={() => aoVerificarAtualizacao?.()}>
                    {atualizacao?.verificando ? "Verificando" : "Verificar atualizações"}
                  </Button>
                )
              }
            />
            {atualizacao?.erro ? (
              <p role="alert" style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--mb-danger)" }}>
                {atualizacao.erro}
              </p>
            ) : null}
            {atualizacao?.verificado && !atualizacao.disponivel && !atualizacao.verificando && !atualizacao.erro ? (
              <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--mb-text-2)" }}>
                Você está usando a versão mais recente.
              </p>
            ) : null}
          </Card>
        ) : null}
        </div>
      </div>
    </div>
  );
}
