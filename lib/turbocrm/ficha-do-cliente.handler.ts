/**
 * TurboCRM: o que o cliente escreve na conversa (CPF, nascimento, moto de
 * interesse) vai direto para a ficha dele e para o card aberto. Só onde o campo
 * está vazio: nunca sobrescreve o que o consultor preencheu. Sem IA e sem rede.
 */
import type { EventHandler, HandlerResult } from "@/lib/event-log/dispatcher";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

import { lerDados, preencherCliente, temDados } from "./preencher-cliente";

export const FICHA_DO_CLIENTE_HANDLER_KEY = "turbocrm-ficha-do-cliente.v1";

const pronto = (status: HandlerResult["status"], detail: string): HandlerResult => ({
  consumer_key: FICHA_DO_CLIENTE_HANDLER_KEY,
  status,
  detail,
});

export const fichaDoClienteHandler: EventHandler = {
  key: FICHA_DO_CLIENTE_HANDLER_KEY,
  naOrgParada: "roda",
  events: ["message.received"],
  async handle(row): Promise<HandlerResult> {
    const messageId = typeof row.payload.message_id === "string" ? row.payload.message_id : null;
    const contactId = typeof row.payload.contact_id === "string" ? row.payload.contact_id : null;
    if (!messageId || !contactId) return pronto("skipped", "evento sem mensagem ou contato");

    try {
      const admin = createAdminClient();
      const { data: msg, error: msgErr } = await admin
        .from("messages")
        .select("body, direction")
        .eq("id", messageId)
        .eq("organization_id", row.organization_id)
        .maybeSingle();
      if (msgErr) return pronto("error", msgErr.message);
      if (!msg || msg.direction !== "inbound" || !msg.body) return pronto("skipped", "sem texto do cliente");

      const lidos = lerDados(msg.body);
      if (!temDados(lidos)) return pronto("skipped", "sem cpf, nascimento nem modelo");

      const mudou = await preencherCliente(admin, row.organization_id, contactId, lidos);
      if (mudou) logger.info("[turbocrm-ficha] cliente preenchido pela conversa", { organization_id: row.organization_id });
      return pronto(mudou ? "ok" : "skipped", mudou ? "preenchido" : "nada novo");
    } catch (err) {
      return pronto("error", err instanceof Error ? err.message : String(err));
    }
  },
};
