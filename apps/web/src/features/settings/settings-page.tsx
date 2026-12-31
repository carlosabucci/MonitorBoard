import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { Button, CabecalhoPagina, Field, PilulaFiltro, Segmentado, Select } from "@monitorboard/ui-kit";
import "./configuracoes.css";
import { carregarIdioma, idiomaCarregado, texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { FORMATOS_DE_DATA, FORMATO_DE_DATA_PADRAO, type FormatoDeData } from "../../lib/format";
import { AtalhosSecao } from "./atalhos-secao";
import { EditProfileModal } from "./edit-profile-modal";
import { ChangePasswordModal, type TrocaDeSenha } from "./change-password-modal";
import { TwoFactorModal } from "./two-factor-modal";
import { SessionsModal, type SessaoAtiva } from "./sessions-modal";
import { DeleteAccountModal } from "./delete-account-modal";
import { guardarSilencio, silencioLigado } from "../../platform/preferencias-locais";
import { lerCru, reduzirFoto } from "./foto-de-perfil";

type CanalIntegracao = {
  id: string;
  nome: string;
  /** Preço do canal, como o mockup mostra à direita: "grátis", "R$ 240/mês". */
  preco: string;
  conectado: boolean;
  descricao?: string;
  /** Rodapé do popover: "Conectado como carlosabucci". */
  conta?: string;
  metricas?: { rotulo: string; valor: string; faisca: string }[];
};

type ChaveDaSecao =
  | "conta"
  | "seguranca"
  | "notificacoes"
  | "aparencia"
  | "atalhos"
  | "integracoes"
  | "cobranca";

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

export type SecaoPreferencias = "conta" | "seguranca" | "notificacoes" | "aparencia" | "integracoes" | "cobranca";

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
  /** Formato de data escolhido (#73): `padrao`, `curto`, `longo` ou `iso`. */
  formatoDeData: FormatoDeData;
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
  /** Formato de data salvo (`padrao`, `curto`, `longo`, `iso`). */
  formatoDeData?: FormatoDeData;
  /** Quem grava o formato escolhido: a preferência e o formatador do app. */
  aoMudarFormatoDeData?: (formato: FormatoDeData) => void;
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
  /** Canal de atualização: estável ou beta, derivado da versão (#876). */
  canal?: "estavel" | "beta" | null;
  /** Abre "O que mudou" da versão instalada; sem notas guardadas, o item não aparece. */
  aoVerNovidades?: () => void;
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
      {
        rotulo: "PRs",
        valor: "24",
        faisca:
          "M1.0 13.6 C4.3 13.6 4.3 8.0 7.7 8.0 C11.0 8.0 11.0 10.8 14.3 10.8 C17.7 10.8 17.7 5.2 21.0 5.2 C24.3 5.2 24.3 8.0 27.7 8.0 C31.0 8.0 31.0 2.4 34.3 2.4 C37.7 2.4 37.7 5.2 41.0 5.2",
      },
      {
        rotulo: "Issues",
        valor: "18",
        faisca:
          "M1.0 2.4 C4.3 2.4 4.3 8.0 7.7 8.0 C11.0 8.0 11.0 2.4 14.3 2.4 C17.7 2.4 17.7 13.6 21.0 13.6 C24.3 13.6 24.3 8.0 27.7 8.0 C31.0 8.0 31.0 13.6 34.3 13.6 C37.7 13.6 37.7 13.6 41.0 13.6",
      },
      {
        rotulo: "Revisões",
        valor: "9",
        faisca:
          "M1.0 13.6 C4.3 13.6 4.3 8.0 7.7 8.0 C11.0 8.0 11.0 8.0 14.3 8.0 C17.7 8.0 17.7 2.4 21.0 2.4 C24.3 2.4 24.3 8.0 27.7 8.0 C31.0 8.0 31.0 2.4 34.3 2.4 C37.7 2.4 37.7 2.4 41.0 2.4",
      },
      {
        rotulo: "Cobertura",
        valor: "82%",
        faisca:
          "M1.0 13.6 C4.3 13.6 4.3 13.6 7.7 13.6 C11.0 13.6 11.0 8.0 14.3 8.0 C17.7 8.0 17.7 8.0 21.0 8.0 C24.3 8.0 24.3 8.0 27.7 8.0 C31.0 8.0 31.0 2.4 34.3 2.4 C37.7 2.4 37.7 2.4 41.0 2.4",
      },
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
        background: ligado ? "#18181b" : "#d4d4d8",
        borderColor: ligado ? "#18181b" : "#d4d4d8",
        padding: 0,
        cursor: "pointer",
        position: "relative",
        flex: "0 0 auto",
        // classe com a transição de cor em 180ms, pelo token do kit
      }}
      className="mb-config-interruptor"
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          // `left` fixo e o movimento em `transform`: animar `left` obriga a
          // recalcular layout a cada quadro (#149).
          left: 2,
          width: 14,
          height: 14,
          borderRadius: 999,
          background: "#fff",
          boxShadow: "0 1px 2px rgba(0,0,0,0.25)",
          transform: ligado ? "translateX(14px)" : "none",
        }}
        className="mb-config-botao"
      />
    </button>
  );
}

/**
 * Bloco de uma seção de Configurações. O mockup usa um cartão só para a tela
 * inteira (`.setwrap`, com a coluna de seções dentro); por isso o bloco não
 * desenha borda própria, só o título, a nota e as linhas.
 */
function Bloco({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, lineHeight: "20px", color: "var(--mb-text)" }}>{titulo}</h2>
      {subtitulo ? <p style={{ margin: "6px 0 10px", fontSize: 12.5, lineHeight: "18px", color: "var(--mb-text-3)" }}>{subtitulo}</p> : null}
      {children}
    </section>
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

/**
 * O ícone do botão de salvar. É o do mockup: um check dentro de um quadrado
 * de cantos redondos. Antes era um disquete, que é a metáfora de 1990 e não a
 * da referência.
 */
const IconeSalvar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.7" y="3.7" width="16.6" height="16.6" rx="5.2" />
    <path d="m8.5 12.1 2.4 2.4 4.6-5" />
  </svg>
);

function Campo({
  rotulo,
  valor,
  aoMudar,
  tipo = "text",
}: {
  /** Título da linha: é o rótulo visível, então o do campo fica só para leitor de tela. */
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  tipo?: string;
}) {
  return (
    <div style={{ width: 260 }}>
      <Field rotulo={rotulo} rotuloOculto type={tipo} value={valor} onChange={(e) => aoMudar(e.target.value)} />
    </div>
  );
}

/** Aviso da troca de idioma: carregando ou falhou (#1035). */
function AvisoDeIdioma({ carregando, falhou }: { carregando: boolean; falhou: boolean }) {
  if (!carregando && !falhou) return null;
  return (
    <p
      role={falhou ? "alert" : "status"}
      style={{ margin: "8px 0 0", fontSize: 12, lineHeight: 1.45, color: falhou ? "var(--mb-danger, #b42318)" : "var(--mb-text-3)" }}
    >
      {falhou ? texto("preferencias.idioma.falhou") : texto("preferencias.idioma.carregando")}
    </p>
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
        gridTemplateColumns: colunaFixa ? "220px minmax(0, 1fr)" : undefined,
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
      {direita ? <div style={colunaFixa ? { maxWidth: 280 } : undefined}>{direita}</div> : null}
    </div>
  );
}

/** Faísca pequena do mockup: 42x16, mesmo traço para canal e métricas. */
function FaiscaCanal({ d }: { d: string }) {
  return (
    <svg width="42" height="16" viewBox="0 0 42 16" aria-hidden="true">
      <path d={d} stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Ícones da coluna de seções, os mesmos traços do mockup. */
function IconeSecao({ chave }: { chave: ChaveDaSecao }) {
  const comum = {
    width: 15,
    height: 15,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (chave === "conta") {
    return (
      <svg {...comum} strokeWidth={1.9}>
        <circle cx="12" cy="12" r="3.1" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </svg>
    );
  }
  if (chave === "seguranca") {
    return (
      <svg {...comum} strokeWidth={1.9}>
        <circle cx="12" cy="12" r="8.4" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (chave === "notificacoes") {
    return (
      <svg {...comum} strokeWidth={1.9}>
        <path d="M12 3.6a5.6 5.6 0 0 1 5.6 5.6c0 4.1 1.3 5.7 1.3 5.7H5.1s1.3-1.6 1.3-5.7A5.6 5.6 0 0 1 12 3.6Z" />
        <path d="M10.5 19.1a2 2 0 0 0 3 0" />
      </svg>
    );
  }
  if (chave === "aparencia") {
    return (
      <svg {...comum} strokeWidth={1.6}>
        <rect x="3" y="4.5" width="18" height="15" rx="3.2" />
        <path d="M9.2 9v6" />
      </svg>
    );
  }
  if (chave === "atalhos") {
    return (
      <svg {...comum} strokeWidth={1.6}>
        <rect x="2.8" y="6.4" width="18.4" height="11.2" rx="2.6" />
        <path d="M6.4 10h.01M9.6 10h.01M12.8 10h.01M16 10h.01M8 14h8" />
      </svg>
    );
  }
  if (chave === "integracoes") {
    return (
      <svg {...comum} strokeWidth={1.6}>
        <path d="M21 12a9 9 0 1 1-2.6-6.4" />
        <path d="M21 3v5h-5" />
      </svg>
    );
  }
  return (
    <svg {...comum} strokeWidth={1.9}>
      <rect x="3.6" y="6.2" width="16.8" height="13" rx="4.6" />
      <path d="M3.6 10.5h9.6c1.1 0 2 .9 2 2s-.9 2-2 2H3.6" />
      <circle cx="16.2" cy="12.5" r="1.05" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Ícone do canal no popover: traço do mockup para GitHub, inicial para o resto. */
function IconeCanal({ nome, pequeno = false }: { nome: string; pequeno?: boolean }) {
  if (nome === "GitHub") {
    return (
      <svg width={pequeno ? 13 : 18} height={pequeno ? 13 : 18} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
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
  formatoDeData = FORMATO_DE_DATA_PADRAO,
  aoMudarFormatoDeData,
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
  canal = null,
  aoVerNovidades,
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
  /**
   * Idioma que está sendo baixado (#1035): inglês e espanhol são arquivos
   * separados, e a linha mostra que está carregando em vez de trocar a seleção
   * e deixar a tela no idioma antigo sem explicação.
   */
  const [idiomaCarregando, setIdiomaCarregando] = useState<Idioma | null>(null);
  const [idiomaFalhou, setIdiomaFalhou] = useState(false);

  /**
   * Escolher idioma pede o dicionário dele antes: se o download falhar, a
   * seleção anterior fica de pé e a linha avisa, em vez de a tela trocar de
   * idioma e mostrar texto em português com o rótulo em inglês.
   */
  const escolherIdioma = async (novo: Idioma) => {
    if (novo === idioma || idiomaCarregando) return;
    setIdiomaFalhou(false);
    if (idiomaCarregado(novo)) {
      setIdioma(novo);
      return;
    }
    setIdiomaCarregando(novo);
    const chegou = await carregarIdioma(novo);
    setIdiomaCarregando(null);
    if (!chegou) {
      setIdiomaFalhou(true);
      return;
    }
    setIdioma(novo);
  };
  const arquivoRef = useRef<HTMLInputElement>(null);
  // Formulário da conta: edita em memória e salva no botão da barra, como o mockup.
  const [formConta, setFormConta] = useState({ nome, email, cargo });
  const [inicioSemana, setInicioSemana] = useState("segunda");
  const [notificacoes, setNotificacoes] = useState(notificacoesIniciais);
  /**
   * Silêncio das notificações nativas (#867). Não vai no payload de
   * preferências: é uma decisão deste computador, guardada no armazenamento
   * local por `preferencias-locais`.
   */
  const [silencio, setSilencio] = useState(() => silencioLigado());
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
    { chave: "atalhos", rotulo: texto("preferencias.secao.atalhos") },
    { chave: "integracoes", rotulo: texto("preferencias.secao.integracoes") },
    { chave: "cobranca", rotulo: texto("preferencias.cobranca.titulo") },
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
  const alternarSilencio = () => {
    const novo = !silencio;
    guardarSilencio(novo);
    setSilencio(novo);
  };

  async function escolherFoto(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    if (!arquivo || !aoTrocarFoto) return;
    // O campo é limpo antes do trabalho assíncrono: o `File` já está em mãos e
    // assim dá para escolher o mesmo arquivo de novo.
    e.target.value = "";

    // 256x256 antes de virar data URL: foto de celular ia inteira para o
    // `localStorage` e para a API. Se o navegador não conseguir reduzir, a
    // foto crua ainda vale mais do que nada.
    const reduzida = await reduzirFoto(arquivo);
    const foto = reduzida ?? (await lerCru(arquivo));
    if (foto) aoTrocarFoto(foto);
  }

  async function salvar() {
    if (!aoSalvar) return;
    setSalvando(true);
    setErroSalvar(null);
    try {
      await aoSalvar({ tema, densidade, idioma, formatoDeData, notificacoes, compartilharDados: compartilhar, analytics });
      setSalvo(true);
      if (timerDoSalvo.current !== null) window.clearTimeout(timerDoSalvo.current);
      timerDoSalvo.current = window.setTimeout(() => setSalvo(false), 2000);
    } catch (e) {
      setErroSalvar(e instanceof Error && e.message ? e.message : texto("preferencias.erroSalvar"));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 22px 12px 21px" }}>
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
      {/* As ações e a pílula vão na faixa do cabeçalho, como no mockup: a
          faixa ganha as duas linhas (título com as ações à direita, filtros com
          a pílula) e mede os 100px da régua, igual às outras telas. Antes a
          Configurações era a única tela com a faixa de 56px, porque as duas
          ações tinham descido para a fileira da pílula. */}
      <CabecalhoPagina
        titulo={texto("preferencias.titulo")}
        subtitulo={texto("preferencias.resumo")}
        acoes={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              onClick={() => setFormConta({ nome, email, cargo })}
              style={{ border: 0, background: "transparent", padding: "0 12px", borderRadius: 8, fontSize: 13, lineHeight: "32px", color: "var(--mb-text-2)", cursor: "pointer" }}
            >
              {texto("preferencias.descartar")}
            </button>
            <Button tamanho="sm" variante="primaria" icone={<IconeSalvar />} onClick={() => void salvar()} carregando={salvando}>
              {salvo ? texto("preferencias.salvo") : texto("preferencias.salvarAlteracoes")}
            </Button>
          </span>
        }
        filtros={
          /* A pílula é fixa na referência: engrenagem e "Preferências da conta",
             não o nome da seção aberta. */
          <PilulaFiltro seta={false} icone={<IconeSecao chave="conta" />}>
            {texto("preferencias.barra")}
          </PilulaFiltro>
        }
      />

      {erroSalvar ? (
        <p role="alert" style={{ margin: 0, fontSize: 12.5, color: "var(--mb-danger)" }}>
          {erroSalvar}
        </p>
      ) : null}

      {/* Um cartão só para a tela, com a coluna de seções dentro: `.setwrap`
          do mockup (190px + conteúdo, borda única, raio 12). */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "190px minmax(0, 1fr)",
          border: "1px solid var(--mb-border)",
          borderRadius: 12,
          background: "var(--p-painel, var(--mb-surface))",
          overflow: "hidden",
          minHeight: 520,
        }}
      >
        {/*
          Coluna de seções: item de 30px, raio 8, a seção aberta em cinza claro,
          com o ícone de cada seção, como no mockup.
        */}
        <nav
          aria-label={texto("preferencias.titulo")}
          style={{ display: "flex", flexDirection: "column", gap: 2, padding: 10, borderRight: "1px solid var(--mb-border)" }}
        >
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
                  // `.setnav a{padding:7px 10px}` na referência: com 13.5px de
                  // corpo, o item fica com 34px e o passo entre itens com 36.
                  padding: "9px 10px",
                  border: 0,
                  borderRadius: 8,
                  background: ativa ? "var(--p-inset, var(--mb-surface-2))" : "transparent",
                  color: ativa ? "var(--p-texto, var(--mb-text))" : "var(--p-suave, var(--mb-text-2))",
                  fontWeight: ativa ? 500 : 400,
                  fontSize: 13.5,
                  textAlign: "left",
                  cursor: "pointer",
                  gap: 8,
                }}
              >
                <IconeSecao chave={item.chave} />
                {item.rotulo}
              </button>
            );
          })}
        </nav>

        <div
          key={secao}
          className="mb-config-secao"
          style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0, padding: "18px 20px 22px" }}
        >
        {secao === "conta" && (
          <Bloco titulo={texto("preferencias.secao.conta")} subtitulo={texto("preferencias.conta.nota")}>
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.foto")}
              descricao={texto("preferencias.conta.fotoNota")}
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
                        aria-label={texto("preferencias.conta.escolherFoto")}
                        style={{ display: "none" }}
                        onChange={escolherFoto}
                      />
                      <Button tamanho="sm" variante="secundaria" onClick={() => arquivoRef.current?.click()}>
                        {foto ? texto("preferencias.conta.trocarFoto") : texto("preferencias.conta.adicionarFoto")}
                      </Button>
                      {foto ? (
                        <Button tamanho="sm" variante="fantasma" onClick={() => aoTrocarFoto(null)}>
                          {texto("preferencias.conta.removerFoto")}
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
              direita={<Campo rotulo={texto("preferencias.conta.nome")} valor={formConta.nome} aoMudar={(v) => setFormConta((f) => ({ ...f, nome: v }))} />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.email")}
              descricao={texto("preferencias.conta.emailNota")}
              direita={<Campo rotulo={texto("preferencias.conta.email")} valor={formConta.email} aoMudar={(v) => setFormConta((f) => ({ ...f, email: v }))} tipo="email" />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.cargo")}
              descricao={texto("preferencias.conta.cargoNota")}
              direita={<Campo rotulo={texto("preferencias.conta.cargo")} valor={formConta.cargo} aoMudar={(v) => setFormConta((f) => ({ ...f, cargo: v }))} />}
            />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.idioma")}
              descricao={texto("preferencias.conta.idiomaNota")}
              direita={
                <Segmentado
                  rotulo={texto("preferencias.conta.idioma")}
                  valor={idioma}
                  aoMudar={(v) => void escolherIdioma(v as Idioma)}
                  opcoes={[
                    { valor: "pt", rotulo: "PT" },
                    { valor: "en", rotulo: "EN" },
                    { valor: "es", rotulo: "ES" },
                  ]}
                />
              }
            />
            <AvisoDeIdioma carregando={idiomaCarregando !== null} falhou={idiomaFalhou} />
            <Linha
              colunaFixa
              titulo={texto("preferencias.conta.fuso")}
              descricao={texto("preferencias.conta.fusoNota")}
              direita={<Campo rotulo={texto("preferencias.conta.fuso")} valor="America/Sao_Paulo (GMT-3)" aoMudar={() => undefined} />}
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
              direita={
                // A moldura do `Select` é a do `Field`, mas ele não tem a largura
                // fixa do `Campo`: sem esta caixa o controle encolhia para o texto
                // e ficava 39px mais estreito que o fuso horário logo acima.
                <div style={{ width: 260 }}>
                  <Select
                    rotulo={texto("preferencias.conta.formatoData")}
                    rotuloOculto
                    value={formatoDeData}
                    onChange={(evento) => aoMudarFormatoDeData?.(evento.target.value as FormatoDeData)}
                    opcoes={FORMATOS_DE_DATA.map((formato) => ({
                      valor: formato,
                      rotulo: texto(`preferencias.conta.formatoData.${formato}` as ChaveSemVariaveis),
                    }))}
                  />
                </div>
              }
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
          </Bloco>
        )}

        {secao === "seguranca" && (
          <Bloco titulo={texto("preferencias.secao.seguranca")} subtitulo={texto("preferencias.seguranca.nota")}>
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
              descricao={texto("preferencias.seguranca.sessoesNota", undefined, { n: sessoes })}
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
                  title={aoGerenciarIps ? undefined : texto("preferencias.seguranca.semBackendIps")}
                >
                  {texto("preferencias.gerenciar")}
                </Button>
              }
            />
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
          </Bloco>
        )}

        {secao === "notificacoes" && (
          <Bloco titulo={texto("preferencias.secao.notificacoes")} subtitulo={texto("preferencias.notificacoes.nota")}>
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
            <Linha
              titulo={texto("preferencias.notificacoes.silencio")}
              descricao={texto("preferencias.notificacoes.silencioNota")}
              direita={
                <Interruptor
                  ligado={silencio}
                  aoMudar={alternarSilencio}
                  rotulo={texto("preferencias.notificacoes.silencio")}
                />
              }
            />
          </Bloco>
        )}

        {secao === "aparencia" && (
          <Bloco titulo={texto("preferencias.secao.aparencia")} subtitulo={texto("preferencias.aparencia.nota")}>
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
                    <Button key={i} tamanho="sm" variante={idioma === i ? "primaria" : "secundaria"} onClick={() => void escolherIdioma(i)}>
                      {texto(CHAVE_IDIOMA[i])}
                    </Button>
                  ))}
                </span>
              }
            />
            <AvisoDeIdioma carregando={idiomaCarregando !== null} falhou={idiomaFalhou} />
            <Linha
              titulo={texto("preferencias.aparencia.papel")}
              descricao={texto("preferencias.aparencia.papelNota")}
              direita={
                <Button tamanho="sm" variante="secundaria">
                  {texto("preferencias.aparencia.escolher")}
                </Button>
              }
            />
          </Bloco>
        )}


        {secao === "atalhos" && <AtalhosSecao />}

        {secao === "integracoes" && (
          <Bloco
            titulo={texto("preferencias.secao.integracoes")}
            /**
             * Os canais nascem de `CANAIS_DEMO` e a conexão não é real (#404): a
             * seção diz isso na tela, como o Pulse e a ocupação do Calendário.
             */
            subtitulo={`${texto("preferencias.integracoes.nota")} · ${texto("preferencias.integracoes.demo")}`}
          >
            <div style={{ maxWidth: 400 }}>
              <Linha
                titulo={texto("preferencias.integracoes.inscrever")}
                descricao={texto("preferencias.integracoes.inscreverNota")}
                direita={<Interruptor ligado={inscreverCanais} aoMudar={() => setInscreverCanais((v) => !v)} rotulo={texto("preferencias.integracoes.inscrever")} />}
              />
            </div>
            <div style={{ borderTop: "1px solid var(--mb-border)", paddingTop: 21, display: "flex", flexDirection: "column", gap: 2, maxWidth: 400 }}>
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
                        gap: 10,
                        width: "100%",
                        padding: "11px 13px",
                        borderRadius: 10,
                        border: 0,
                        color: "var(--mb-text)",
                        background: aberto ? "var(--p-inset, rgba(128,128,128,0.10))" : "transparent",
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
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 8,
                          border: "1px solid var(--mb-border)",
                          background: "var(--mb-surface)",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "var(--mb-text-2)",
                          flex: "0 0 26px",
                        }}
                        aria-hidden="true"
                      >
                        <IconeCanal nome={canal.nome} pequeno />
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 500 }}>{canal.nome}</span>
                      <span style={{ marginLeft: "auto", fontSize: 14, fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{canal.preco}</span>
                      <span style={{ marginLeft: 10, color: "var(--mb-accent)", display: "inline-flex" }}>
                        <FaiscaCanal d="M1.0 13.6 C4.3 13.6 4.3 9.1 7.7 9.1 C11.0 9.1 11.0 11.4 14.3 11.4 C17.7 11.4 17.7 4.6 21.0 4.6 C24.3 4.6 24.3 6.9 27.7 6.9 C31.0 6.9 31.0 2.4 34.3 2.4 C37.7 2.4 37.7 4.6 41.0 4.6" />
                      </span>
                    </button>

                    {aberto ? (
                      <div
                        style={{
                          position: "absolute",
                          left: -14,
                          top: "calc(100% + 6px)",
                          zIndex: 30,
                          width: 448,
                          borderRadius: 16,
                          border: "1px solid var(--mb-border)",
                          background: "var(--mb-surface)",
                          boxShadow: "0 14px 34px rgba(0,0,0,0.14), 0 2px 6px rgba(0,0,0,0.06)",
                          overflow: "hidden",
                        }}
                      >
                        <div style={{ padding: "16px 16px 14px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span
                              style={{
                                width: 42,
                                height: 42,
                                borderRadius: 12,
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
                              <div style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.01em" }}>{canal.nome}</div>
                              <div style={{ fontSize: 13.5, color: "var(--mb-text-2)", marginTop: 1 }}>{canal.conectado ? texto("preferencias.integracoes.ativo") : texto("preferencias.integracoes.desconectado")}</div>
                            </div>
                          </div>
                          {canal.descricao ? (
                            <div style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--mb-text-2)", margin: "11px 0 13px" }}>{canal.descricao}</div>
                          ) : null}
                          {canal.metricas ? (
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 18px" }}>
                              {canal.metricas.map((m) => (
                                <div key={m.rotulo} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5, color: "var(--mb-text-2)", whiteSpace: "nowrap" }}>
                                  {m.rotulo}{" "}
                                  <b style={{ color: "var(--mb-text)", fontWeight: 600, fontSize: 14, fontVariantNumeric: "tabular-nums" }}>{m.valor}</b>
                                  <span style={{ color: "var(--mb-accent)", display: "inline-flex" }}>
                                    <FaiscaCanal d={m.faisca} />
                                  </span>
                                  <span style={{ color: "var(--mb-text-3)", letterSpacing: "0.06em", fontSize: 12 }}>--</span>
                                </div>
                              ))}
                            </div>
                          ) : null}
                          <div style={{ height: 1, background: "var(--mb-border)", margin: "15px -16px 13px" }} />
                          <div>
                            <label style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 14 }}>
                              <Interruptor ligado={acessoEscrita} aoMudar={() => setAcessoEscrita((v) => !v)} rotulo={texto("preferencias.integracoes.acessoEscrita")} />
                              {texto("preferencias.integracoes.acessoEscrita")}
                            </label>
                          </div>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "14px 16px",
                            minHeight: 63,
                            borderTop: "1px solid var(--mb-border)",
                            background: "var(--mb-surface-2, rgba(128,128,128,0.05))",
                          }}
                        >
                          <span
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 7,
                              border: "1px solid var(--mb-border)",
                              background: "var(--mb-surface)",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: "var(--mb-text-2)",
                              flex: "0 0 auto",
                            }}
                            aria-hidden="true"
                          >
                            <IconeCanal nome={canal.nome} pequeno />
                          </span>
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 500 }}>{canal.nome}</div>
                            <div style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{canal.conta ?? texto("preferencias.integracoes.naoConectado")}</div>
                          </div>
                          <div style={{ marginLeft: "auto" }}>
                            <Button
                              tamanho="sm"
                              variante="secundaria"
                              onClick={() => aoGerenciarIntegracao?.(canal.id)}
                              title={aoGerenciarIntegracao ? undefined : texto("preferencias.integracoes.semBackend")}
                            >
                              {canal.conectado ? texto("preferencias.integracoes.gerenciar") : texto("preferencias.integracoes.conectar")}
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Bloco>
        )}

        {secao === "cobranca" && (
          <Bloco titulo={texto("preferencias.cobranca.titulo")} subtitulo={texto("preferencias.cobranca.nota")}>
            <Linha
              titulo={texto("preferencias.cobranca.plano")}
              descricao={texto("preferencias.cobranca.planoNota")}
              direita={<span style={{ fontSize: 13, fontWeight: 500 }}>{texto("preferencias.cobranca.gratis")}</span>}
            />
            <Linha
              titulo={texto("preferencias.cobranca.faturas")}
              descricao={texto("preferencias.cobranca.faturasNota")}
              direita={
                <Button tamanho="sm" variante="secundaria" disabled title={texto("preferencias.cobranca.semBackend")}>
                  {texto("preferencias.cobranca.verFaturas")}
                </Button>
              }
            />
          </Bloco>
        )}
        {(aoVerificarAtualizacao || aoInstalarAtualizacao) && secao === "conta" ? (
          <Bloco titulo={texto("preferencias.sobre.titulo")} subtitulo={texto("preferencias.sobre.nota")}>
            <Linha
              titulo="MonitorBoard"
              descricao={versao ? texto("preferencias.sobre.versao", undefined, { versao }) : texto("preferencias.sobre.versaoDesconhecida")}
              direita={
                atualizacao?.disponivel ? (
                  <Button tamanho="sm" variante="primaria" carregando={atualizacao.instalando} onClick={() => aoInstalarAtualizacao?.()}>
                    {atualizacao.instalando ? texto("preferencias.sobre.instalando") : texto("preferencias.sobre.instalar", undefined, { versao: atualizacao.novaVersao ?? texto("preferencias.sobre.atualizacao") })}
                  </Button>
                ) : (
                  <Button tamanho="sm" variante="secundaria" carregando={atualizacao?.verificando} onClick={() => aoVerificarAtualizacao?.()}>
                    {atualizacao?.verificando ? texto("preferencias.sobre.verificando") : texto("preferencias.sobre.verificar")}
                  </Button>
                )
              }
            />
            {canal ? (
              <Linha
                titulo={texto("atualizacao.canal")}
                descricao={
                  canal === "beta"
                    ? texto("atualizacao.canal.beta")
                    : texto("atualizacao.canal.estavel")
                }
                direita={
                  aoVerNovidades ? (
                    <Button tamanho="sm" variante="secundaria" onClick={aoVerNovidades}>
                      {texto("atualizacao.verNovidades")}
                    </Button>
                  ) : undefined
                }
              />
            ) : null}
            {atualizacao?.erro ? (
              <p role="alert" style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--mb-danger)" }}>
                {atualizacao.erro}
              </p>
            ) : null}
            {atualizacao?.verificado && !atualizacao.disponivel && !atualizacao.verificando && !atualizacao.erro ? (
              <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--mb-text-2)" }}>
                {texto("preferencias.atualizacao.atualizado")}
              </p>
            ) : null}
          </Bloco>
        ) : null}
        </div>
      </div>
    </div>
  );
}
