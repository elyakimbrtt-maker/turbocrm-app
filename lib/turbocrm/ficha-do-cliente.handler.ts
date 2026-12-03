/**
 * TurboCRM: quando o cliente responde a ficha da análise, CPF e data de
 * nascimento vão direto para o card aberto dele — só nos funis que declaram os
 * campos `cpf` / `data_nascimento`, e só onde o campo ainda está vazio (nunca
 * sobrescreve o que o consultor já preencheu). Sem IA e sem rede.
 */
import type { EventHandler, HandlerResult } from "@/lib/event-log/dispatcher";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

import { lerFicha } from "./ficha-do-cliente";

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

      const ficha = lerFicha(msg.body);
      if (!ficha.cpf && !ficha.data_nascimento) return pronto("skipped", "sem cpf nem nascimento");

      const { data: leads, error: leadsErr } = await admin
        .from("crm_leads")
        .select("id, pipeline_id, custom_fields")
        .eq("organization_id", row.organization_id)
        .eq("contact_id", contactId)
        .eq("status", "open");
      if (leadsErr) return pronto("error", leadsErr.message);
      if (!leads?.length) return pronto("skipped", "contato sem negócio aberto");

      const pipelineIds = [...new Set(leads.map((l) => l.pipeline_id))];
      const { data: pipelines, error: pipeErr } = await admin
        .from("crm_pipelines")
        .select("id, settings")
        .eq("organization_id", row.organization_id)
        .in("id", pipelineIds);
      if (pipeErr) return pronto("error", pipeErr.message);
      const camposDoFunil = new Map(
        (pipelines ?? []).map((p) => {
          const fields = ((p.settings as { fields?: { key?: string }[] } | null)?.fields ?? []).map((f) => f.key);
          return [p.id, new Set(fields)];
        }),
      );

      let gravados = 0;
      for (const lead of leads) {
        const atuais = (lead.custom_fields ?? {}) as Record<string, unknown>;
        const declarados = camposDoFunil.get(lead.pipeline_id) ?? new Set();
        const novos: Record<string, string> = {};
        for (const [chave, valor] of Object.entries(ficha)) {
          const vazio = atuais[chave] === undefined || atuais[chave] === null || atuais[chave] === "";
          if (valor && declarados.has(chave) && vazio) novos[chave] = valor;
        }
        if (!Object.keys(novos).length) continue;
        const { error } = await admin
          .from("crm_leads")
          .update({ custom_fields: { ...atuais, ...novos } })
          .eq("id", lead.id)
          .eq("organization_id", row.organization_id);
        if (error) return pronto("error", error.message);
        gravados++;
      }
      if (gravados) logger.info("[turbocrm-ficha] card preenchido pela ficha do cliente", { organization_id: row.organization_id, leads: gravados });
      return pronto(gravados ? "ok" : "skipped", `cards=${gravados}`);
    } catch (err) {
      return pronto("error", err instanceof Error ? err.message : String(err));
    }
  },
};
