/**
 * TurboCRM: foto e documento do cliente (RG, CNH, comprovante) não vão para a IA
 * sem a loja pedir. Com uma chave de IA cadastrada, o worker de mídia mandaria
 * toda imagem e todo PDF ao provedor para descrever — e documento de identidade
 * é dado pessoal sensível (LGPD). O padrão é NÃO ler; a organização libera com
 * `organizations.settings.turbocrm.ler_imagens_com_ia = true`.
 * Áudio segue sendo transcrito normalmente.
 */
export const TIPOS_QUE_PEDEM_LIBERACAO: ReadonlySet<string> = new Set(["image", "document"]);

export function podeLerComIa(tipo: string, settings: unknown): boolean {
  if (!TIPOS_QUE_PEDEM_LIBERACAO.has(tipo)) return true;
  const turbo = (settings as { turbocrm?: { ler_imagens_com_ia?: unknown } } | null)?.turbocrm;
  return turbo?.ler_imagens_com_ia === true;
}
