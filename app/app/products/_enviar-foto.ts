/** Acima disto a foto é reduzida: foto de celular passa de 5 MB e o WhatsApp recomprime de qualquer jeito. */
const LIMITE_SEM_REDUZIR = 1_500_000;
const LADO_MAXIMO = 1600;

async function preparar(arquivo: File): Promise<Blob> {
  if (/^image\/(jpeg|png)$/.test(arquivo.type) && arquivo.size <= LIMITE_SEM_REDUZIR) return arquivo;
  try {
    const img = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
    const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
    const tela = document.createElement("canvas");
    tela.width = Math.round(img.width * escala);
    tela.height = Math.round(img.height * escala);
    tela.getContext("2d")!.drawImage(img, 0, 0, tela.width, tela.height);
    const menor = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/jpeg", 0.85));
    return menor ?? arquivo;
  } catch {
    // O navegador não abre este formato: o servidor confere os bytes e recusa com o motivo.
    return arquivo;
  }
}

/** Sobe uma foto. Devolve `null` quando deu certo, ou o motivo da recusa (pode vir vazio). */
export async function enviarFoto(produtoId: string, arquivo: File): Promise<{ motivo?: string } | null> {
  try {
    const form = new FormData();
    form.append("file", await preparar(arquivo), arquivo.name);
    const res = await fetch(`/api/v1/products/${produtoId}/fotos`, { method: "POST", body: form });
    if (res.ok) return null;
    const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return { motivo: json?.error?.message };
  } catch {
    return {};
  }
}
