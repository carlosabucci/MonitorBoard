/**
 * Estrutura de acessibilidade das telas (#171).
 *
 * O que dá para provar em jsdom: cada tela tem um `h1` só (o título do
 * cabeçalho), a hierarquia de títulos não pula nível, o cabeçalho é um
 * `<header>` de verdade e toda coluna da direita é um `complementary` com nome.
 *
 * A leitura com NVDA/VoiceOver não se prova aqui: ela tem roteiro próprio em
 * `docs/a11y/roteiro-leitor-de-tela.md`.
 */
import "@testing-library/jest-dom/vitest";
import { ToastProvider } from "@monitorboard/ui-kit";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { Painel } from "../Painel";
import { Gestao } from "../Gestao";
import { Relatorios } from "../Relatorios";
import { Feedback } from "../Feedback";
import { Financeiro } from "../Financeiro";
import { Recrutamento } from "../Recrutamento";
import { Pulse } from "../Pulse";
import { Calendario } from "../Calendario";
import { Okrs } from "../Okrs";
import { TodoPage } from "../features/todo/todo-page";
import { ProjectsPage } from "../features/projects/projects-page";
import { TeamPage } from "../features/team/team-page";
import { NotificationsPage } from "../features/notifications/notifications-page";
import { AnnouncementsPage } from "../features/announcements/announcements-page";
import { InboxPage } from "../features/inbox/inbox-page";
import { SettingsPage } from "../features/settings/settings-page";
import type { DadosRelatorios } from "../relatorios-dados";

/** Relatórios recebe os dados por prop: aqui, o conjunto vazio de produção. */
const RELATORIOS_VAZIOS: DadosRelatorios = {
  concluidasNoMes: 0,
  semanas: [],
  porArea: [],
  situacao: { concluidas: 0, emAndamento: 0, aFazer: 0, atrasadas: 0 },
  projetos: [],
  tempoMedioCiclo: null,
  horasRegistradas: null,
  projetosNoPrazo: { dentro: 0, total: 0 },
};

const TELAS: { nome: string; tela: ReactElement }[] = [
  { nome: "Visão geral", tela: <Painel /> },
  { nome: "Tarefas", tela: <TodoPage /> },
  { nome: "Projetos", tela: <ProjectsPage /> },
  { nome: "Equipe", tela: <TeamPage /> },
  { nome: "Notificações", tela: <NotificationsPage /> },
  { nome: "Calendário", tela: <Calendario /> },
  { nome: "OKR", tela: <Okrs /> },
  { nome: "Relatórios", tela: <Relatorios {...RELATORIOS_VAZIOS} /> },
  { nome: "Comunicados", tela: <AnnouncementsPage /> },
  { nome: "Caixa de entrada", tela: <InboxPage /> },
  { nome: "Financeiro", tela: <Financeiro /> },
  { nome: "Contratação", tela: <Recrutamento /> },
  { nome: "Pulse", tela: <Pulse /> },
  { nome: "Configurações", tela: <SettingsPage /> },
  { nome: "Gestão", tela: <Gestao /> },
  { nome: "Feedback", tela: <Feedback /> },
];

/** As telas usam `useToast`: monta com o provider do kit, como o shell faz. */
const renderTela = (tela: ReactElement) => render(<ToastProvider>{tela}</ToastProvider>);

/** Níveis de título na ordem do documento, para achar pulo de hierarquia. */
function niveisDeTitulo(raiz: HTMLElement): number[] {
  return Array.from(raiz.querySelectorAll("h1, h2, h3, h4, h5, h6")).map((h) => Number(h.tagName.slice(1)));
}

describe("estrutura das 16 telas", () => {
  beforeEach(() => {
    // As telas nascem vazias sem API; o conteúdo de demonstração é o que dá
    // seção, cartão e coluna lateral para conferir.
    vi.stubEnv("VITE_MOCKS", "1");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  for (const { nome, tela } of TELAS) {
    describe(nome, () => {
      it("tem um h1 só, o título da tela", () => {
        renderTela(tela);
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      });

      it("não pula nível de título", () => {
        const { container } = renderTela(tela);
        const niveis = niveisDeTitulo(container);
        let maior = 0;
        for (const nivel of niveis) {
          expect(nivel, `pulou de h${maior} para h${nivel}`).toBeLessThanOrEqual(maior + 1);
          maior = Math.max(maior, nivel);
        }
      });

      it("abre com o cabeçalho da tela em <header>", () => {
        const { container } = renderTela(tela);
        const cabecalho = container.querySelector("header");
        expect(cabecalho).toBeTruthy();
        // O `h1` da tela mora no cabeçalho.
        expect(cabecalho?.querySelector("h1")).toBeTruthy();
      });

      it("nada clicável fica fora da ordem do Tab", () => {
        const { container } = renderTela(tela);

        // Foco móvel (roving tabindex) é legítimo: um grupo de botões em que só
        // um está no Tab e as setas andam entre eles. O que não pode existir é
        // grupo inteiro fora do Tab — é o caso clássico de "só o mouse alcança".
        const grupos = new Map<Element, HTMLElement[]>();
        for (const botao of Array.from(container.querySelectorAll<HTMLElement>("button, a[href]"))) {
          if (botao.getAttribute("tabindex") !== "-1") continue;
          const pai = botao.parentElement!;
          grupos.set(pai, [...(grupos.get(pai) ?? []), botao]);
        }
        for (const [pai, fora] of grupos) {
          const alcancaveis = Array.from(
            pai.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]), a[href]:not([tabindex="-1"]), [role="button"]:not([tabindex="-1"])'),
          );
          expect(alcancaveis.length, `grupo sem nenhum botão no Tab (${fora.length} fora)`).toBeGreaterThan(0);
        }

        // `role="button"` (as células do calendário, por exemplo) precisa dizer
        // como recebe foco: `0` no alvo da vez, `-1` no resto do grupo.
        for (const alvo of Array.from(container.querySelectorAll<HTMLElement>('[role="button"]'))) {
          expect(alvo.getAttribute("tabindex")).not.toBeNull();
        }
      });

      it("toda coluna da direita é um complementary com nome", () => {
        const { container } = renderTela(tela);
        for (const coluna of Array.from(container.querySelectorAll("aside"))) {
          expect(coluna).toHaveAccessibleName();
        }
      });
    });
  }
});
