import { Component, type ErrorInfo, type ReactNode } from "react";
import { texto } from "@monitorboard/i18n";

/**
 * Limite de erro por tela.
 *
 * Sem ele, um erro de render (ou um chunk que não carrega) derrubava a árvore
 * inteira: o app ficava em branco, sem barra lateral e sem mensagem. Aconteceu
 * de verdade ao abrir o Feedback com o chunk em 404 — o `Suspense` trata o
 * carregamento, não a falha, e a exceção subia até a raiz.
 *
 * Aqui o estrago fica contido na tela: a navegação continua de pé e a pessoa
 * tem dois caminhos — tentar de novo (remonta o conteúdo) ou recarregar (o que
 * resolve chunk velho depois de um deploy).
 */
export type LimiteDeErroProps = {
  /** Nome da tela, para a mensagem dizer onde foi. */
  nome: string;
  /**
   * Para onde vai o erro. O app passa o coletor dele; sem coletor, o erro fica
   * no console do webview — que é o que existe hoje, e não um log do app.
   */
  aoFalhar?: (erro: Error, info: ErrorInfo) => void;
  children: ReactNode;
};

type Estado = { erro: Error | null; tentativa: number };

export class LimiteDeErro extends Component<LimiteDeErroProps, Estado> {
  state: Estado = { erro: null, tentativa: 0 };

  static getDerivedStateFromError(erro: Error): Partial<Estado> {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo): void {
    // O componente não inventa um coletor: quem monta decide para onde o erro
    // vai. Sem `aoFalhar`, sobra o console do webview — o suficiente para
    // depurar, insuficiente para virar registro do app (#721).
    this.props.aoFalhar?.(erro, info);
    console.error(`[tela ${this.props.nome}]`, erro, info.componentStack);
  }

  private tentarDeNovo = () => {
    this.setState((atual) => ({ erro: null, tentativa: atual.tentativa + 1 }));
  };

  render(): ReactNode {
    const { erro, tentativa } = this.state;
    // `display: contents` porque este wrapper não pode virar caixa: a tela é
    // montada dentro de cadeias de `flex: 1` (a mesma classe de bug do
    // compositor do inbox, #633), e um `div` sem estilo no meio delas quebra o
    // esticamento. Com `contents` o `key` continua remontando o conteúdo e
    // nenhum elemento novo entra no layout.
    if (!erro) return <div key={tentativa} style={{ display: "contents" }}>{this.props.children}</div>;

    return (
      <div
        role="alert"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          maxWidth: 520,
          padding: "18px 20px",
          border: "1px solid var(--mb-border)",
          borderRadius: 12,
          background: "var(--mb-surface)",
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600 }}>{texto("casca.erro.titulo", undefined, { tela: this.props.nome })}</span>
        <span style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--mb-text-2)" }}>{texto("casca.erro.corpo")}</span>
        <span style={{ display: "flex", gap: 8, marginTop: 2 }}>
          <button
            type="button"
            onClick={this.tentarDeNovo}
            style={{
              height: 30,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid var(--mb-border-strong, var(--mb-border))",
              background: "var(--mb-surface-2)",
              color: "var(--mb-text)",
              fontSize: 12.5,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            {texto("casca.erro.tentar")}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              height: 30,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid var(--mb-border-strong, var(--mb-border))",
              background: "var(--mb-surface-2)",
              color: "var(--mb-text)",
              fontSize: 12.5,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            {texto("casca.erro.recarregar")}
          </button>
        </span>
      </div>
    );
  }
}
