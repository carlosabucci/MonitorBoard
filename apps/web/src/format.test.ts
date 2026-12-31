import { afterEach, describe, expect, it } from "vitest";
import {
  _tamanhoDoCache,
  definirFormatoDeData,
  definirIdiomaAtivo,
  formatarComFormato,
  formatarData,
  formatarDataDePrazo,
  formatarDataHora,
  formatarHora,
  formatarIntervalo,
  formatarMoeda,
  formatarMoedaCompacta,
  formatarNumero,
  formatarPercentual,
  formatarPeriodoDoTrimestre,
  formatarRelativo,
  formatoDeDataEmUso,
  simboloMoeda,
} from "./lib/format";

/** O Intl usa espaço não separável em alguns locales; o teste compara espaço comum. */
const normal = (s: string) => s.replace(/\u00a0/g, " ");

describe("formatarData", () => {
  it("formata por idioma", () => {
    expect(formatarData("2026-12-28T12:00:00-03:00", "pt")).toBe("28/12/2026");
    expect(formatarData("2026-12-28T12:00:00-03:00", "en")).toBe("12/28/2026");
    expect(formatarData("2026-12-28T12:00:00-03:00", "es")).toBe("28/12/2026");
  });

  it("usa o fuso do app por padrão", () => {
    // 01:00 UTC do dia 29 é 22:00 do dia 28 em São Paulo.
    expect(formatarData("2026-12-29T01:00:00Z", "pt")).toBe("28/12/2026");
    expect(formatarData("2026-12-29T01:00:00Z", "pt", "UTC")).toBe("29/12/2026");
  });

  it("data inválida vira travessão, não 'Invalid Date'", () => {
    expect(formatarData("nao é data")).toBe("—");
  });
});

describe("formatarDataHora e formatarHora", () => {
  it("mostra data e hora", () => {
    expect(normal(formatarDataHora("2026-12-28T14:30:00-03:00", "pt"))).toMatch(/^28\/12\/2026,? 14:30$/);
  });

  it("mostra só a hora", () => {
    expect(formatarHora("2026-12-28T14:30:00-03:00", "pt")).toMatch(/14:30/);
  });
});

describe("formatarRelativo", () => {
  const agora = new Date("2026-12-28T15:00:00-03:00");

  it("corta em agora, horas e data absoluta", () => {
    expect(formatarRelativo("2026-12-28T14:59:30-03:00", "pt", agora)).toBe("agora"); // 30 s
    expect(formatarRelativo("2026-12-28T14:59:00-03:00", "pt", agora)).toBe("há 0 h"); // 60 s
    expect(formatarRelativo("2026-12-28T13:00:00-03:00", "pt", agora)).toBe("há 2 h");
    expect(formatarRelativo("2026-12-27T15:00:00-03:00", "pt", agora)).toBe("27/12/2026"); // 24 h
  });

  it("traduz o relativo", () => {
    expect(formatarRelativo("2026-12-28T13:00:00-03:00", "en", agora)).toBe("2h ago");
    expect(formatarRelativo("2026-12-28T13:00:00-03:00", "es", agora)).toBe("hace 2 h");
    expect(formatarRelativo("2026-12-28T14:59:45-03:00", "en", agora)).toBe("just now");
  });
});

describe("formatarNumero, formatarMoeda e formatarPercentual", () => {
  it("número com separador do idioma", () => {
    expect(formatarNumero(1234.56, "pt")).toBe("1.234,56");
    expect(formatarNumero(1234.56, "en")).toBe("1,234.56");
  });

  it("moeda formatada por locale, sem converter", () => {
    expect(normal(formatarMoeda(1234.56, "pt"))).toContain("1.234,56");
    expect(normal(formatarMoeda(1234.56, "en"))).toContain("1,234.56");
    expect(normal(formatarMoeda(1234.56, "pt"))).toContain("R$");
  });

  it("moeda compacta usa a escala do idioma", () => {
    expect(normal(formatarMoedaCompacta(1_500_000, "pt"))).toBe("R$ 1,5 mi");
    expect(normal(formatarMoedaCompacta(1_500_000, "en"))).toBe("R$1.5M");
    expect(normal(formatarMoedaCompacta(1_500_000, "es"))).toBe("1,5 M R$");
  });

  it("abaixo de mil a moeda compacta mostra o valor cheio", () => {
    // O compacto do Intl não compacta abaixo de mil e ainda arredonda para uma
    // casa: 850 virava "R$ 850,0".
    expect(normal(formatarMoedaCompacta(850, "pt"))).toBe("R$ 850,00");
    expect(normal(formatarMoedaCompacta(0, "pt"))).toBe("R$ 0,00");
    expect(normal(formatarMoedaCompacta(-850, "en"))).toBe("-R$850.00");
  });

  it("o símbolo da moeda aparece nos três idiomas", () => {
    // Sem `narrowSymbol`, o espanhol escreve "BRL" e o real some da tela.
    for (const idioma of ["pt", "en", "es"] as const) {
      expect(normal(formatarMoeda(1234.56, idioma))).toContain("R$");
    }
  });

  it("percentual a partir de pontos percentuais", () => {
    expect(normal(formatarPercentual(34.9, "pt"))).toBe("34,9%");
    expect(normal(formatarPercentual(34.9, "en"))).toBe("34.9%");
  });

  it("valor não finito vira travessão", () => {
    expect(formatarNumero(Number.NaN)).toBe("—");
    expect(formatarMoeda(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("formatarIntervalo", () => {
  const inicio = "2026-12-21T12:00:00-03:00";
  const fim = "2026-12-27T12:00:00-03:00";
  /** O intervalo do Intl usa espaço fino em volta do travessão; compara-se com espaço comum. */
  const semEspacoFino = (s: string) => normal(s).replace(/[\u2009\u202f]/g, " ");

  it("usa o formato de intervalo de cada idioma", () => {
    // Cada idioma abrevia o mês do seu jeito e não repete o que já está claro:
    // montar "a – b" na mão dava "21 dez – 27 dez" nos três.
    expect(semEspacoFino(formatarIntervalo(inicio, fim, undefined, "en"))).toBe("Dec 21 – 27, 2026");
    expect(semEspacoFino(formatarIntervalo(inicio, fim, undefined, "pt"))).toBe("21 – 27 de dez. de 2026");
    expect(semEspacoFino(formatarIntervalo(inicio, fim, undefined, "es"))).toBe("21–27 dic 2026");
  });

  it("data inválida vira travessão", () => {
    expect(formatarIntervalo("nao é data", fim)).toBe("—");
  });
});

describe("simboloMoeda", () => {
  it("devolve só o símbolo, no idioma ativo", () => {
    expect(simboloMoeda("pt")).toBe("R$");
    expect(simboloMoeda("en")).toBe("R$");
    expect(simboloMoeda("es")).toBe("R$");
  });
});

describe("cache de formatters", () => {
  it("não cria um formatter por chamada", () => {
    const antes = _tamanhoDoCache();
    for (let i = 0; i < 50; i++) {
      formatarData("2026-12-28T12:00:00-03:00", "pt");
      formatarNumero(1000 + i, "pt");
    }
    const depois = _tamanhoDoCache();
    expect(depois - antes).toBeLessThanOrEqual(1);
  });
});

describe("idioma ativo", () => {
  it("a formatação segue o idioma que a interface está usando", () => {
    definirIdiomaAtivo("en");
    try {
      expect(formatarData("2026-12-28T12:00:00-03:00")).toBe("12/28/2026");
      expect(formatarComFormato(new Date("2026-12-28T12:00:00-03:00"), { month: "short" })).toBe("Dec");
    } finally {
      definirIdiomaAtivo("pt");
    }
  });

  it("o idioma explícito vence o ativo", () => {
    definirIdiomaAtivo("en");
    try {
      expect(formatarData("2026-12-28T12:00:00-03:00", "pt")).toBe("28/12/2026");
    } finally {
      definirIdiomaAtivo("pt");
    }
  });
});

describe("formatarComFormato", () => {
  it("mantém o dia que a pessoa vê, sem deslocar por fuso", () => {
    // O caso que as telas usavam: data sem hora, lida no fuso do sistema.
    const d = new Date("2026-12-26T00:00:00");
    expect(formatarComFormato(d, { day: "2-digit", month: "short" }, "pt")).toBe("26 de dez.");
  });

  it("valor inválido vira travessão", () => {
    expect(formatarComFormato(new Date("nao-e-data"), { day: "2-digit" })).toBe("—");
  });
});

describe("formatarPeriodoDoTrimestre", () => {
  it("escreve o período do trimestre como a referência", () => {
    expect(formatarPeriodoDoTrimestre("Q4 2026", "pt")).toBe("out – dez 2026");
    expect(formatarPeriodoDoTrimestre("Q1 2027", "pt")).toBe("jan – mar 2027");
  });

  it("aceita o rótulo já montado e o período sem ano", () => {
    expect(formatarPeriodoDoTrimestre("Q4 2026 · out – dez", "pt")).toBe("out – dez 2026");
    expect(formatarPeriodoDoTrimestre("Q4 2026", "pt", { comAno: false })).toBe("out – dez");
  });

  it("traduz os meses", () => {
    expect(formatarPeriodoDoTrimestre("Q4 2026", "en")).toBe("Oct – Dec 2026");
    expect(formatarPeriodoDoTrimestre("Q4 2026", "es")).toBe("oct – dic 2026");
  });

  it("devolve o valor cru quando não é trimestre", () => {
    expect(formatarPeriodoDoTrimestre("anual", "pt")).toBe("anual");
  });
});

/**
 * Formato de data escolhido em Configurações (#73).
 *
 * O padrão é "o de sempre": `formatarData` continua numérico e o prazo continua
 * por extenso, então nenhuma tela muda de print enquanto ninguém escolher. Os
 * três formatos explícitos valem para as duas famílias de data.
 */
describe("formato de data escolhido", () => {
  afterEach(() => {
    definirFormatoDeData("padrao");
  });

  it("no padrão, a data curta é numérica e o prazo é por extenso", () => {
    expect(formatarData("2026-12-28T12:00:00-03:00", "pt")).toBe("28/12/2026");
    expect(formatarDataDePrazo("2026-12-28T12:00:00-03:00", "pt")).toBe("28 dez 2026");
  });

  it("longo escreve a data curta por extenso", () => {
    definirFormatoDeData("longo");
    expect(normal(formatarData("2026-12-28T12:00:00-03:00", "pt"))).toBe("28 dez 2026");
  });

  it("curto escreve o prazo em números", () => {
    definirFormatoDeData("curto");
    expect(formatarDataDePrazo("2026-12-28T12:00:00-03:00", "pt")).toBe("28/12/2026");
  });

  it("iso escreve ano-mês-dia, e sem ano fica mês-dia", () => {
    definirFormatoDeData("iso");
    expect(formatarData("2026-12-28T12:00:00-03:00", "pt")).toBe("2026-12-28");
    expect(formatarDataDePrazo("2026-12-28T12:00:00-03:00", "pt", false)).toBe("12-28");
  });

  it("formato desconhecido volta ao padrão em vez de quebrar a data", () => {
    definirFormatoDeData("aa" as never);
    expect(formatoDeDataEmUso()).toBe("padrao");
    expect(formatarData("2026-12-28T12:00:00-03:00", "pt")).toBe("28/12/2026");
  });
});
