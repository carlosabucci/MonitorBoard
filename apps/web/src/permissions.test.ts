/**
 * Testes do RBAC do app.
 *
 * `permissions.ts` decide quais páginas cada cargo vê — é código de segurança,
 * não de layout: um erro aqui mostra Financeiro para quem não deveria. Estes
 * testes fixam a matriz e, principalmente, os casos de borda: cargo `pending`
 * não vê nada e cargo desconhecido cai nas páginas básicas.
 */
import { describe, expect, it } from "vitest";
import {
  canAccessPage,
  filterNavLinks,
  getAccessiblePages,
  getDefaultPage,
  guardPage,
  type Page,
  type RoleName,
} from "./lib/permissions";

const TODAS: Page[] = [
  "overview", "inbox", "todo", "notifications", "calendar",
  "team", "projects", "okr", "reports", "announcements",
  "settings", "finances", "hiring", "pulse", "management", "feedback",
];

const BASICAS: Page[] = ["overview", "inbox", "todo", "notifications", "calendar", "settings"];

const CARGOS: RoleName[] = [
  "owner", "admin", "manager", "tech_lead", "hr", "recruiter", "finance", "legal",
  "senior_dev", "senior_designer", "senior_pm", "team_lead", "devops",
  "data_analyst", "qa_engineer", "employee", "junior_dev", "junior_designer",
  "junior_pm", "intern", "pending",
];

describe("canAccessPage", () => {
  it("todo cargo com acesso vê as páginas básicas", () => {
    for (const cargo of CARGOS.filter((c) => c !== "pending")) {
      for (const pagina of BASICAS) {
        expect(canAccessPage(cargo, pagina), `${cargo} em ${pagina}`).toBe(true);
      }
    }
  });

  it("owner e admin veem tudo", () => {
    for (const cargo of ["owner", "admin"] as RoleName[]) {
      for (const pagina of TODAS) {
        expect(canAccessPage(cargo, pagina), `${cargo} em ${pagina}`).toBe(true);
      }
    }
  });

  it("cargo pendente não vê nenhuma página", () => {
    // É o caso de segurança: quem ainda não teve cargo aprovado não entra em nada.
    for (const pagina of TODAS) {
      expect(canAccessPage("pending", pagina), `pending em ${pagina}`).toBe(false);
    }
  });

  it("financeiro vê Financeiro e Relatórios, mas não Equipe", () => {
    expect(canAccessPage("finance", "finances")).toBe(true);
    expect(canAccessPage("finance", "reports")).toBe(true);
    expect(canAccessPage("finance", "team")).toBe(false);
  });

  it("RH vê Equipe, Pulse, Comunicados e Gestão", () => {
    for (const pagina of ["team", "pulse", "announcements", "management"] as Page[]) {
      expect(canAccessPage("hr", pagina), `hr em ${pagina}`).toBe(true);
    }
    expect(canAccessPage("hr", "finances")).toBe(false);
  });

  it("recrutamento vê Contratação e Gestão, não Financeiro", () => {
    expect(canAccessPage("recruiter", "hiring")).toBe(true);
    expect(canAccessPage("recruiter", "management")).toBe(true);
    expect(canAccessPage("recruiter", "finances")).toBe(false);
  });

  it("manager vê gestão do dia a dia, não Financeiro nem Contratação", () => {
    for (const pagina of ["team", "projects", "okr", "reports", "pulse", "announcements"] as Page[]) {
      expect(canAccessPage("manager", pagina), `manager em ${pagina}`).toBe(true);
    }
    expect(canAccessPage("manager", "finances")).toBe(false);
    expect(canAccessPage("manager", "hiring")).toBe(false);
  });

  it("cargo desconhecido cai nas páginas básicas", () => {
    const desconhecido = "cargo_que_nao_existe" as RoleName;
    expect(canAccessPage(desconhecido, "todo")).toBe(true);
    expect(canAccessPage(desconhecido, "finances")).toBe(false);
  });
});

describe("getAccessiblePages", () => {
  it("owner recebe todas as páginas", () => {
    expect(getAccessiblePages("owner").sort()).toEqual([...TODAS].sort());
  });

  it("cargo básico recebe só as básicas", () => {
    expect(getAccessiblePages("intern").sort()).toEqual([...BASICAS].sort());
  });

  it("cargo pendente recebe lista vazia", () => {
    expect(getAccessiblePages("pending")).toEqual([]);
  });
});

describe("filterNavLinks e guardPage", () => {
  const links: { page: Page; rotulo: string }[] = [
    { page: "overview", rotulo: "Visão geral" },
    { page: "finances", rotulo: "Financeiro" },
    { page: "team", rotulo: "Equipe" },
  ];

  it("filtra os links pelo cargo", () => {
    expect(filterNavLinks(links, "finance").map((l) => l.rotulo)).toEqual(["Visão geral", "Financeiro"]);
    expect(filterNavLinks(links, "pending")).toEqual([]);
  });

  it("guardPage mantém a página permitida e redireciona a proibida", () => {
    expect(guardPage("finance", "finances")).toBe("finances");
    expect(guardPage("finance", "team")).toBe("overview");
  });

  it("getDefaultPage é a visão geral para todo cargo", () => {
    for (const cargo of CARGOS) {
      expect(getDefaultPage(cargo)).toBe("overview");
    }
  });
});
