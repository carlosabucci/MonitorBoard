/**
 * A foto do perfil, reduzida antes de virar data URL.
 *
 * Uma foto de celular tem alguns milhares de pixels de lado e vira um data URL
 * de megabytes: isso ia inteiro para o `localStorage` (que tem poucos MB para
 * o site todo) e para a API, e o avatar na tela tem 32 px. Aqui ela é desenhada
 * num quadrado de 256, que é o dobro do maior avatar do app — sobra para tela
 * densa e não sobra peso.
 */

/** Lado do quadrado guardado, em pixels. */
export const LADO_DA_FOTO = 256;

/**
 * Desenha a imagem num quadrado de `LADO_DA_FOTO`, cortando o excesso no
 * centro (nada de esticar). Devolve o data URL em JPEG, ou `null` quando o
 * navegador não deixa desenhar.
 */
export function desenharFoto(
  origem: CanvasImageSource,
  largura: number,
  altura: number,
): string | null {
  if (!largura || !altura) return null;
  const lado = Math.min(largura, altura);
  const canvas = document.createElement("canvas");
  canvas.width = LADO_DA_FOTO;
  canvas.height = LADO_DA_FOTO;
  const contexto = canvas.getContext("2d");
  if (!contexto) return null;
  contexto.drawImage(
    origem,
    (largura - lado) / 2,
    (altura - lado) / 2,
    lado,
    lado,
    0,
    0,
    LADO_DA_FOTO,
    LADO_DA_FOTO,
  );
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Carrega o arquivo numa `Image`; rejeita quando o navegador não consegue ler. */
function carregarImagem(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const imagem = new Image();
    imagem.onload = () => resolve(imagem);
    imagem.onerror = () => reject(new Error("imagem-ilegivel"));
    imagem.src = url;
  });
}

/** Reduz o arquivo a um quadrado de 256. `null` quando não deu para reduzir. */
export async function reduzirFoto(arquivo: File): Promise<string | null> {
  let url: string | null = null;
  try {
    url = URL.createObjectURL(arquivo);
    const imagem = await carregarImagem(url);
    return desenharFoto(imagem, imagem.naturalWidth, imagem.naturalHeight);
  } catch {
    return null;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

/** O data URL cru do arquivo: o plano B de quem não conseguiu reduzir. */
export function lerCru(arquivo: File): Promise<string | null> {
  return new Promise((resolve) => {
    const leitor = new FileReader();
    leitor.onload = (evento) =>
      resolve(typeof evento.target?.result === "string" ? evento.target.result : null);
    leitor.onerror = () => resolve(null);
    leitor.readAsDataURL(arquivo);
  });
}
