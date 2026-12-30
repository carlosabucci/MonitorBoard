import { Button, Modal } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { linhasDasNovidades } from "./novidades";

/**
 * "O que mudou": as notas da versão, como o manifesto do GitHub Releases as
 * entrega. Abre pelo aviso de atualização e, uma vez por versão, depois de
 * instalar (#876).
 */
export type NovidadesModalProps = {
  aberto: boolean;
  versao: string;
  notas: string;
  aoFechar: () => void;
};

export function NovidadesModal({ aberto, versao, notas, aoFechar }: NovidadesModalProps) {
  const linhas = linhasDasNovidades(notas);

  return (
    <Modal
      aberto={aberto}
      onFechar={aoFechar}
      titulo={texto("atualizacao.oQueMudou.titulo", undefined, { versao })}
      descricao={texto("atualizacao.oQueMudou.descricao")}
      rotuloFechar={texto("atualizacao.entendi")}
      acoes={
        <Button tamanho="sm" variante="primaria" onClick={aoFechar}>
          {texto("atualizacao.entendi")}
        </Button>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 320, overflowY: "auto" }}>
        {linhas.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("atualizacao.semNotas")}
          </p>
        ) : (
          linhas.map((linha, indice) =>
            linha.tipo === "titulo" ? (
              <h3
                key={`${indice}-${linha.texto}`}
                style={{ margin: "6px 0 0", fontSize: 13, fontWeight: 700, color: "var(--mb-text)" }}
              >
                {linha.texto}
              </h3>
            ) : linha.tipo === "item" ? (
              <p
                key={`${indice}-${linha.texto}`}
                style={{ margin: 0, paddingLeft: 14, position: "relative", fontSize: 12.5, color: "var(--mb-text-2)" }}
              >
                <span aria-hidden="true" style={{ position: "absolute", left: 2 }}>•</span>
                {linha.texto}
              </p>
            ) : (
              <p key={`${indice}-${linha.texto}`} style={{ margin: 0, fontSize: 12.5, color: "var(--mb-text-2)" }}>
                {linha.texto}
              </p>
            ),
          )
        )}
      </div>
    </Modal>
  );
}
