import { useEffect, useState } from "react";
import { Button, Field, IconButton, Menu, Modal, duration, easing } from "@monitorboard/ui-kit";

/**
 * Catálogo do ui-kit.
 *
 * Não é tela do produto: é a página onde cada primitivo aparece em todos os
 * estados, nos dois temas e com o movimento real. Serve para revisar antes de
 * levar o componente para dentro de uma tela.
 *
 * Abre em `#/ui`.
 */

const IconeMais = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeFechar = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.7 2.7l6.6 6.6M9.3 2.7l-6.6 6.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconeMais2 = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconeSeta = () => (
  <svg viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2 7h9M8 4l3 3-3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

type SecaoProps = { titulo: string; nota?: string; children: React.ReactNode };

function Secao({ titulo, nota, children }: SecaoProps) {
  return (
    <section style={{ marginBottom: 40 }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px" }}>{titulo}</h2>
      {nota ? <p style={{ fontSize: 12.5, color: "var(--mb-text-3)", margin: "0 0 14px" }}>{nota}</p> : null}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          padding: 20,
          borderRadius: 12,
          border: "1px solid var(--mb-border)",
          background: "var(--mb-surface)",
        }}
      >
        {children}
      </div>
    </section>
  );
}

export function UiCatalog() {
  // Tema pela URL (`#/ui?tema=escuro`) para poder mandar o link do estado que
  // quer revisar, e para o print automático sair no tema certo.
  // Estado inicial por URL, só para print e revisão: `#/ui?modal=1`.
  const [modalAberto, setModalAberto] = useState(() => window.location.hash.includes("modal=1"));
  const [tema, setTema] = useState<"claro" | "escuro">(() =>
    window.location.hash.includes("tema=escuro") ? "escuro" : "claro",
  );
  const [carregando, setCarregando] = useState(false);

  // O tema é aplicado no wrapper, não no body: assim o catálogo não depende de
  // um efeito ter rodado para o texto ficar legível.
  useEffect(() => {
    document.documentElement.dataset.mbTema = tema;
  }, [tema]);

  return (
    <div
      className="mb-ui"
      style={{
        minHeight: "100vh",
        background: tema === "claro" ? "#f6f6f6" : "#0a0a0a",
        transition: "background 180ms ease-out",
      }}
    >
    <div style={{ maxWidth: 980, margin: "0 auto", padding: "40px 24px 80px" }}>
      <header style={{ marginBottom: 32, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>ui-kit</h1>
          <p style={{ fontSize: 13, color: "var(--mb-text-3)", margin: "4px 0 0" }}>
            primitivos, estados e movimento — {duration.base}ms base, {easing.spring} na mola
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variante={tema === "claro" ? "primaria" : "secundaria"} tamanho="sm" onClick={() => setTema("claro")}>
            Claro
          </Button>
          <Button variante={tema === "escuro" ? "primaria" : "secundaria"} tamanho="sm" onClick={() => setTema("escuro")}>
            Escuro
          </Button>
        </div>
      </header>

      <Secao titulo="Button" nota="primária, secundária, fantasma · com ícone · carregando · desabilitado">
        <Button variante="primaria">Nova tarefa</Button>
        <Button variante="secundaria">Exportar</Button>
        <Button variante="fantasma">Cancelar</Button>
        <Button variante="secundaria" icone={<IconeSeta />}>
          Ver relatório
        </Button>
        <Button
          variante="primaria"
          carregando={carregando}
          onClick={() => {
            setCarregando(true);
            window.setTimeout(() => setCarregando(false), 1600);
          }}
        >
          Salvar alterações
        </Button>
        <Button variante="secundaria" disabled>
          Desabilitado
        </Button>
      </Secao>

      <Secao titulo="Button · pequeno" nota="26px, para barra de filtro e rodapé de cartão">
        <Button tamanho="sm" variante="primaria">
          Filtrar
        </Button>
        <Button tamanho="sm">Últimos 90 dias</Button>
        <Button tamanho="sm" variante="fantasma">
          Limpar
        </Button>
      </Secao>

      <Secao titulo="Field" nota="34px · rótulo, dica e erro · ícone à esquerda, sufixo à direita · multilinha">
        <div style={{ display: "grid", gridTemplateColumns: "260px 260px", gap: "16px 20px", alignItems: "start", width: "100%" }}>
          <Field rotulo="Nome do projeto" placeholder="Ex.: Onboarding" defaultValue="Redesign do painel" />
          <Field rotulo="Cliente" dica="Aparece no cabeçalho do relatório." placeholder="Buscar cliente" />
          <Field rotulo="E-mail" erro="Endereço inválido — falta o @." defaultValue="ana.silva" obrigatorio />
          <Field rotulo="Orçamento" dica="Em reais, sem centavos." sufixo="BRL" defaultValue="48000" />
          <Field
            rotulo="Buscar"
            placeholder="Buscar em 16 telas"
            icone={
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="7" cy="7" r="4.4" stroke="currentColor" strokeWidth="1.4" />
                <path d="M10.4 10.4L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            }
          />
          <Field rotulo="Responsável" defaultValue="Marina Prado" disabled dica="Somente leitura neste painel." />
          <div style={{ gridColumn: "1 / -1" }}>
            <Field
              multilinha
              rotulo="Descrição"
              dica="Até 280 caracteres."
              placeholder="O que este painel acompanha?"
              defaultValue="Acompanha as metas do trimestre e o andamento de cada frente."
            />
          </div>
        </div>
      </Secao>

      <Secao titulo="IconButton" nota="32px em círculo · o ⋯ aprovado · tom de perigo no fechar">
        <IconButton rotulo="Mais opções" icone={<IconeMais />} />
        <IconButton rotulo="Adicionar" icone={<IconeMais2 />} />
        <IconButton rotulo="Fechar" icone={<IconeFechar />} tom="perigo" />
        <IconButton rotulo="Desabilitado" icone={<IconeMais />} disabled />
      </Secao>

      <Secao titulo="Menu" nota="⋯ com mola, vidro, foco preso e setas do teclado">
        <Menu
          rotulo="Ações da visão geral"
          abertoInicial={window.location.hash.includes("menu=1")}
          itens={[
            { rotulo: "Exportar CSV", icone: <IconeSeta />, onSelect: () => undefined },
            { rotulo: "Histórico", icone: <IconeMais />, onSelect: () => undefined },
            { rotulo: "Atualizar automaticamente", icone: <IconeMais2 />, onSelect: () => undefined },
            { rotulo: "Excluir painel", icone: <IconeFechar />, perigo: true, onSelect: () => undefined },
          ]}
          gatilho={(props) => (
            <IconButton
              ref={props.ref}
              rotulo="Mais opções"
              icone={<IconeMais />}
              onClick={props.onClick}
              aria-haspopup="menu"
              aria-expanded={props["aria-expanded"]}
              aria-controls={props["aria-controls"]}
            />
          )}
        />
        <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>
          clique para abrir · Esc fecha · setas navegam
        </span>
      </Secao>

      <Secao titulo="Modal" nota="mola na entrada, blur no fundo, foco preso, Esc e clique fora fecham">
        <Button variante="primaria" onClick={() => setModalAberto(true)}>
          Abrir modal
        </Button>
        <Modal
          aberto={modalAberto}
          onFechar={() => setModalAberto(false)}
          titulo="Nova tarefa"
          descricao="O que precisa ser feito, para quem e até quando."
          acoes={
            <>
              <Button variante="fantasma" onClick={() => setModalAberto(false)}>
                Cancelar
              </Button>
              <Button variante="primaria" onClick={() => setModalAberto(false)}>
                Criar tarefa
              </Button>
            </>
          }
        >
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ fontSize: 13, color: "var(--mb-text-2)" }}>Título</div>
            <div style={{ height: 32, borderRadius: 8, border: "1px solid var(--mb-border)", background: "var(--mb-surface-2)" }} />
            <div style={{ fontSize: 13, color: "var(--mb-text-2)" }}>Responsável</div>
            <div style={{ height: 32, borderRadius: 8, border: "1px solid var(--mb-border)", background: "var(--mb-surface-2)" }} />
          </div>
        </Modal>
      </Secao>

      <Secao titulo="Vidro" nota="três níveis de blur sobre um fundo colorido, com fallback sem backdrop-filter">
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 132,
            borderRadius: 12,
            overflow: "hidden",
            background: "linear-gradient(120deg,#1f7a4d 0%,#2f6fb3 45%,#b3591f 100%)",
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: 16,
          }}
        >
          <div className="mb-glass-1" style={{ flex: 1, height: 84, borderRadius: 10 }} />
          <div className="mb-glass-2" style={{ flex: 1, height: 84, borderRadius: 10 }} />
          <div className="mb-glass-3" style={{ flex: 1, height: 84, borderRadius: 10 }} />
        </div>
      </Secao>

      <Secao titulo="Entrada escalonada" nota="20ms entre itens, no máximo oito">
        <div className="mb-stagger" style={{ display: "grid", gap: 8, width: "100%" }}>
          {Array.from({ length: 8 }, (_, i) => (
            <div
              key={i}
              style={{
                height: 36,
                borderRadius: 8,
                border: "1px solid var(--mb-border)",
                background: "var(--mb-surface-2)",
                display: "flex",
                alignItems: "center",
                padding: "0 12px",
                fontSize: 13,
                color: "var(--mb-text-2)",
              }}
            >
              Linha {i + 1}
            </div>
          ))}
        </div>
      </Secao>
    </div>
    </div>
  );
}
