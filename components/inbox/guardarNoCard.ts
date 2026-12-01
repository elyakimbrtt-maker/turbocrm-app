/**
 * TurboCRM: o cliente manda CNH, RG ou comprovante pelo WhatsApp e o consultor
 * guarda no card dele com um clique, sem baixar e subir de novo. Usa o MESMO
 * anexo do card ("Documentos e contrato"), com a validação e o audit de lá.
 */
import { apiClient } from "@/lib/api/client";
import { extFromMime } from "@/lib/messaging/media/types";
import type { Message } from "@/lib/types/messaging";

/** O campo de arquivo do funil de vendas da loja. */
export const CAMPO_DE_DOCUMENTOS = "documentos";

interface ResumoDoContato {
  data: { leads: Array<{ id: string; status: string; updated_at?: string | null }> };
}

export async function guardarNoCard(message: Message): Promise<void> {
  const resumo = await apiClient.get<ResumoDoContato>(`/api/v1/contacts/${message.contact_id}/crm-summary`);
  const negocio = resumo.data.leads.find((l) => l.status === "open") ?? resumo.data.leads[0];
  if (!negocio) throw new Error("sem_card");

  const res = await fetch(`/api/v1/messages/${message.id}/media`);
  if (!res.ok) throw new Error("sem_arquivo");
  const blob = await res.blob();
  const mime = blob.type || message.media_mime || "application/octet-stream";
  const nome =
    (typeof message.metadata?.filename === "string" && message.metadata.filename) ||
    `documento-${new Date(message.sent_at).toISOString().slice(0, 10)}.${extFromMime(mime)}`;

  const form = new FormData();
  form.append("file", new File([blob], nome, { type: mime }));
  form.append("field_key", CAMPO_DE_DOCUMENTOS);
  const up = await fetch(`/api/v1/leads/${negocio.id}/attachments`, { method: "POST", body: form });
  if (!up.ok) {
    throw new Error("falhou");
  }
}
