import { useMemo, useRef, useState } from "react";
import { Button, Checkbox, Modal, Radio, Select } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import {
  lerCsv,
  mapearColunas,
  validarLinhas,
  LIMITES,
  type ColunaEsperada,
  type EscolhaEmDuplicata,
  type LinhaLida,
  type ProblemaDaLinha,
} from "../../csv-importar";
import { importsApi, type ResultadoDaImportacao } from "../../api";

/**
 * Importação de CSV, a partir da tela (#871).
 *
 * Quatro passos: escolher o arquivo, dizer qual coluna é qual, olhar as
 * primeiras linhas e confirmar. O relatório volta com o que entrou e o que não
 * entrou, linha por linha — importar metade calada é o pior resultado possível.
 *
 * Quem lê e valida é `csv-importar.ts`; aqui só mora a conversa com a pessoa.
 * A validação roda de novo na API: o arquivo pode ter sido trocado entre a
 * prévia e o envio, e a segunda validação é a que vale.
 */
export type AlvoDaImportacao = "team" | "tasks";

export type ImportarModalProps = {
  aberto: boolean;
  alvo: AlvoDaImportacao;
  aoFechar: () => void;
  /** Avisa a tela para recarregar a lista depois do lote. */
  aoConcluir?: (resultado: ResultadoDaImportacao) => void;
  /** Injeção para teste; em produção é a rota de importação. */
  enviar?: (alvo: AlvoDaImportacao, corpo: Record<string, unknown>) => Promise<ResultadoDaImportacao>;
};

const COLUNAS: Record<AlvoDaImportacao, ColunaEsperada[]> = {
  team: [
    { chave: "nome", titulo: "Nome", obrigatoria: true },
    { chave: "email", titulo: "E-mail", obrigatoria: true },
    { chave: "dept", titulo: "Área", obrigatoria: false },
  ],
  tasks: [
    { chave: "titulo", titulo: "Título", obrigatoria: true },
    { chave: "projeto", titulo: "Projeto", obrigatoria: false },
    { chave: "responsavel", titulo: "Responsável", obrigatoria: false },
    { chave: "prazo", titulo: "Prazo", obrigatoria: false },
  ],
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** O que cada tela considera linha válida. */
function validarDaLinha(alvo: AlvoDaImportacao) {
  return (valores: Record<string, string>, linha: number): ProblemaDaLinha[] => {
    const problemas: ProblemaDaLinha[] = [];
    if (alvo === "team") {
      if (!valores.nome) problemas.push({ linha, campo: "nome", motivo: texto("importar.erroNome") });
      if (!EMAIL.test(valores.email ?? "")) {
        problemas.push({ linha, campo: "email", motivo: texto("importar.erroEmail") });
      }
      return problemas;
    }

    if ((valores.titulo ?? "").length < 3) {
      problemas.push({ linha, campo: "titulo", motivo: texto("importar.erroTitulo") });
    }
    if (valores.prazo && !/^\d{4}-\d{2}-\d{2}$/.test(valores.prazo)) {
      problemas.push({ linha, campo: "prazo", motivo: texto("importar.erroPrazo") });
    }
    return problemas;
  };
}

const PREVIA = 20;

export function ImportarModal({ aberto, alvo, aoFechar, aoConcluir, enviar }: ImportarModalProps) {
  const [nomeDoArquivo, setNomeDoArquivo] = useState<string | null>(null);
  const [cabecalho, setCabecalho] = useState<string[]>([]);
  const [linhas, setLinhas] = useState<LinhaLida[]>([]);
  const [mapa, setMapa] = useState<Record<string, number>>({});
  const [problemas, setProblemas] = useState<ProblemaDaLinha[]>([]);
  const [modo, setModo] = useState<EscolhaEmDuplicata>("pular");
  const [convidar, setConvidar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoDaImportacao | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  const colunas = COLUNAS[alvo];
  const faltando = colunas.filter((c) => mapa[c.chave] === undefined && c.obrigatoria);

  const previa = useMemo(() => {
    if (linhas.length === 0 || faltando.length > 0) return { boas: [], ruins: [] };
    return validarLinhas(linhas, mapa, validarDaLinha(alvo));
  }, [linhas, mapa, alvo, faltando.length]);

  function reiniciar() {
    setNomeDoArquivo(null);
    setCabecalho([]);
    setLinhas([]);
    setMapa({});
    setProblemas([]);
    setModo("pular");
    setConvidar(false);
    setErro(null);
    setResultado(null);
    setEnviando(false);
  }

  function fechar() {
    reiniciar();
    aoFechar();
  }

  async function escolherArquivo(evento: React.ChangeEvent<HTMLInputElement>) {
    const selecionado = evento.target.files?.[0];
    if (!selecionado) return;

    setErro(null);
    setResultado(null);

    if (selecionado.size > LIMITES.bytes) {
      setErro(texto("importar.erroTamanho"));
      return;
    }

    const conteudo = await selecionado.text();
    const lido = lerCsv(conteudo);
    const mapeado = mapearColunas(lido.cabecalho, colunas);

    setNomeDoArquivo(selecionado.name);
    setCabecalho(lido.cabecalho);
    setLinhas(lido.linhas);
    setMapa(mapeado.mapa);
    setProblemas([...lido.problemas, ...(mapeado.faltando.length ? [] : [])]);
  }

  async function confirmar() {
    setEnviando(true);
    setErro(null);

    const corpo: Record<string, unknown> = {
      linhas: previa.boas.map((linha) => linha.valores),
      modo,
      ...(alvo === "team" ? { convidar } : {}),
    };

    try {
      const chamar = enviar ?? importsApi.enviar;
      const resposta = await chamar(alvo, corpo);
      setResultado(resposta);
      aoConcluir?.(resposta);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : texto("importar.erroEnvio"));
    } finally {
      setEnviando(false);
    }
  }

  const passo = resultado
    ? "relatorio"
    : linhas.length === 0
      ? "arquivo"
      : faltando.length > 0
        ? "mapear"
        : "previa";

  return (
    <Modal aberto={aberto} onFechar={fechar} titulo={texto("importar.titulo")}>
      <div className="importar">
        {passo === "arquivo" && (
          <>
            <p className="importar-ajuda">{texto("importar.ajuda")}</p>
            <input
              ref={arquivo}
              type="file"
              accept=".csv,text/csv"
              aria-label={texto("importar.escolher")}
              onChange={escolherArquivo}
            />
            <p className="importar-limites">{texto("importar.limites")}</p>
          </>
        )}

        {passo === "mapear" && (
          <>
            <p className="importar-ajuda">
              {texto("importar.faltando", undefined, { campos: faltando.map((c) => c.titulo).join(", ") })}
            </p>
            {/* O `Select` do kit, não o nativo: mesma moldura, mesma seta e
                mesmo foco dos outros campos do app — o nativo desenhava a seta
                colada na borda e destoava do resto do formulário (#871). */}
            {colunas.map((coluna) => (
              <Select
                key={coluna.chave}
                rotulo={coluna.titulo}
                obrigatorio={coluna.obrigatoria}
                vazio={texto("importar.naoUsar")}
                value={mapa[coluna.chave] === undefined ? "" : String(mapa[coluna.chave])}
                onChange={(evento) => {
                  const indice = evento.target.value === "" ? undefined : Number(evento.target.value);
                  setMapa((atual) => {
                    const novo = { ...atual };
                    if (indice === undefined) delete novo[coluna.chave];
                    else novo[coluna.chave] = indice;
                    return novo;
                  });
                }}
                opcoes={cabecalho.map((titulo, indice) => ({
                  valor: String(indice),
                  rotulo: titulo,
                }))}
              />
            ))}
          </>
        )}

        {passo === "previa" && (
          <>
            {nomeDoArquivo ? <p className="importar-arquivo">{nomeDoArquivo}</p> : null}
            <p className="importar-ajuda">
              {texto("importar.resumo", undefined, {
                boas: previa.boas.length,
                ruins: previa.ruins.length,
                total: linhas.length,
              })}
            </p>

            {/* Escolha única do kit: o radio nativo tinha outra métrica e ficava
                solto ao lado dos campos (#871). */}
            <div className="importar-modo" role="radiogroup" aria-label={texto("importar.duplicata")}>
              <Radio
                name="modo"
                rotulo={texto("importar.pular")}
                marcado={modo === "pular"}
                aoMudar={() => setModo("pular")}
              />
              <Radio
                name="modo"
                rotulo={texto("importar.atualizar")}
                marcado={modo === "atualizar"}
                aoMudar={() => setModo("atualizar")}
              />
            </div>

            {alvo === "team" && (
              <Checkbox rotulo={texto("importar.convidar")} marcado={convidar} aoMudar={setConvidar} />
            )}

            <table className="importar-tabela">
              <caption className="importar-legenda">
                {texto("importar.previa", undefined, { n: Math.min(previa.boas.length, PREVIA) })}
              </caption>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  {colunas.map((coluna) => (
                    <th key={coluna.chave} scope="col">
                      {coluna.titulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previa.boas.slice(0, PREVIA).map((linha) => (
                  <tr key={linha.linha}>
                    <td>{linha.linha}</td>
                    {colunas.map((coluna) => (
                      <td key={coluna.chave}>{linha.valores[coluna.chave] ?? ""}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {(previa.ruins.length > 0 || problemas.length > 0) && (
              <ul className="importar-erros">
                {[...problemas, ...previa.ruins].slice(0, PREVIA).map((problema, indice) => (
                  <li key={`${problema.linha}-${indice}`}>
                    {texto("importar.linhaComProblema", undefined, { n: problema.linha, motivo: problema.motivo })}
                  </li>
                ))}
              </ul>
            )}

            <div className="importar-acoes">
              <Button variante="secundaria" onClick={reiniciar}>
                {texto("importar.trocar")}
              </Button>
              <Button variante="primaria" onClick={confirmar} disabled={enviando || previa.boas.length === 0}>
                {enviando ? texto("importar.enviando") : texto("importar.confirmar")}
              </Button>
            </div>
          </>
        )}

        {passo === "relatorio" && resultado && (
          <div role="status" className="importar-relatorio">
            <p>
              {texto("importar.relatorio", undefined, {
                criados: resultado.criados,
                pulados: resultado.pulados,
                atualizados: resultado.atualizados,
              })}
            </p>
            {resultado.convites?.length ? (
              <ul className="importar-convites">
                {resultado.convites.map((convite) => (
                  <li key={convite.code}>
                    {texto("importar.conviteDaLinha", undefined, { n: convite.linha, code: convite.code })}
                  </li>
                ))}
              </ul>
            ) : null}
            {resultado.erros.length > 0 && (
              <ul className="importar-erros">
                {resultado.erros.map((problema, indice) => (
                  <li key={`${problema.linha}-${indice}`}>
                    {texto("importar.linhaComProblema", undefined, { n: problema.linha, motivo: problema.motivo })}
                  </li>
                ))}
              </ul>
            )}
            <div className="importar-acoes">
              <Button variante="primaria" onClick={fechar}>
                {texto("importar.fechar")}
              </Button>
            </div>
          </div>
        )}

        {erro && (
          <p className="importar-erro" role="alert">
            {erro}
          </p>
        )}
      </div>
    </Modal>
  );
}
