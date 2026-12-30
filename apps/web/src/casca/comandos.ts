/**
 * A lista de ações da paleta de comandos (#869).
 *
 * Um comando é uma ação com nome: quem publica sabe o que ele faz, e a paleta
 * não conhece tela nenhuma — ela filtra e entrega o comando escolhido. Assim
 * cada tela publica as ações dela sem a paleta crescer junto.
 */
export type Comando = {
  /** Identidade estável: é o que o teclado segue quando a lista é filtrada. */
  id: string;
  /** O que a pessoa lê na lista. */
  titulo: string;
  /** Agrupamento visual: "Navegar", "Criar", "Conta". */
  grupo: string;
  /** Atalho mostrado ao lado, quando existe. */
  atalho?: string;
  /** O que acontece ao escolher. Comando sem efeito não entra na lista. */
  executar: () => void;
};

/** Sem acento e em minúscula: "Configurações" tem que casar com "configuracoes". */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Filtra por texto, mantendo a ordem em que os comandos foram publicados.
 *
 * Busca vazia devolve tudo: a paleta abre mostrando o que existe, e digitar
 * afunila. O termo é procurado no título e no grupo, então "criar" acha os
 * comandos do grupo "Criar" mesmo sem a palavra no título.
 */
export function filtrarComandos(comandos: Comando[], busca: string): Comando[] {
  const termo = normalizar(busca);
  if (!termo) return comandos;

  return comandos.filter((comando) => {
    const alvo = normalizar(`${comando.titulo} ${comando.grupo}`);
    return alvo.includes(termo);
  });
}
