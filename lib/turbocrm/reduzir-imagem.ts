/**
 * Reduz uma foto no próprio aparelho antes de guardar: o celular entrega 4 MB
 * para um avatar de 32 px. `quadrado` recorta pelo centro; sem ele, mantém a
 * proporção com `lado` no maior lado. Nunca amplia.
 */
export function recorte(largura: number, altura: number, lado: number, quadrado: boolean) {
  const menor = Math.min(largura, altura);
  const sw = quadrado ? menor : largura;
  const sh = quadrado ? menor : altura;
  const escala = Math.min(1, lado / Math.max(sw, sh));
  return {
    sx: (largura - sw) / 2,
    sy: (altura - sh) / 2,
    sw,
    sh,
    dw: Math.round(sw * escala),
    dh: Math.round(sh * escala),
  };
}

/** Devolve JPEG em data URL. Lança se o navegador não conseguir ler o arquivo. */
export async function reduzirImagem(arquivo: Blob, lado: number, quadrado = false): Promise<string> {
  const bitmap = await createImageBitmap(arquivo);
  const r = recorte(bitmap.width, bitmap.height, lado, quadrado);
  const tela = document.createElement("canvas");
  tela.width = r.dw;
  tela.height = r.dh;
  const ctx = tela.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  // JPEG não tem transparência: sem o fundo, PNG recortado viraria preto sujo.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, r.dw, r.dh);
  ctx.drawImage(bitmap, r.sx, r.sy, r.sw, r.sh, 0, 0, r.dw, r.dh);
  return tela.toDataURL("image/jpeg", 0.82);
}
