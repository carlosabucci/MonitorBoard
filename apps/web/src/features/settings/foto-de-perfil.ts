/**
 * A foto do perfil, reduzida antes de virar data URL.
 *
 * Uma foto de celular tem alguns milhares de pixels de lado e vira um data URL
 * de megabytes: isso ia inteiro para o `localStorage` (que tem poucos MB para o
 * site todo) e para a API, e o avatar na tela tem 32 px. Aqui ela é desenhada
 * num quadrado de 256, que é o dobro do maior avatar do app — sobra para tela
 * densa e não sobra peso.
 */

/** Lado do quadrado guardado, em pixels. */
export const LADO_DA_FOTO = 256;

/** Reduz o arquivo a um quadrado de 256, cortando o excesso no centro. */
export async function reduzirFoto(arquivo: File): Promise<string | null> {
  try {
    const imagem = await createImageBitmap(arquivo);
    const lado = Math.min(imagem.width, imagem.height);
    const canvas = document.createElement("canvas");
    canvas.width = LADO_DA_FOTO;
    canvas.height = LADO_DA_FOTO;
    const contexto = canvas.getContext("2d");
    if (!contexto) return null;
    contexto.drawImage(
      imagem,
      (imagem.width - lado) / 2,
      (imagem.height - lado) / 2,
      lado,
      lado,
      0,
      0,
      LADO_DA_FOTO,
      LADO_DA_FOTO,
    );
    imagem.close();
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    // Navegador que não decodifica a imagem: quem chamou decide o plano B.
    return null;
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
