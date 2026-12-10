/**
 * POST /api/v1/contacts/ler-conversas — passa pelas mensagens antigas e preenche
 * moto de interesse, CPF e nascimento de quem já falou isso na conversa. É a
 * mesma leitura da mensagem que chega (sem IA), e também não sobrescreve nada.
 *
 * Um lote por chamada; a tela repete com o `cursor` devolvido até ele vir nulo.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { audit } from "@/lib/audit";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerDados, preencherCliente, temDados, type DadosLidos } from "@/lib/turbocrm/preencher-cliente";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LOTE = 500;
const corpo = z.object({ cursor: z.uuid().nullish() });

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "contacts" });
  if (!authz.ok) return authz.response;
  const orgId = authz.org.orgId;

  const lido = corpo.safeParse(await req.json().catch(() => ({})));
  if (!lido.success) return fail("validation_failed", "Pedido inválido.", 422, { requestId });

  const admin = createAdminClient();
  let consulta = admin
    .from("messages")
    .select("id, body, conversations!inner(contact_id, is_group)")
    .eq("organization_id", orgId)
    .eq("direction", "inbound")
    .eq("conversations.is_group", false)
    .not("body", "is", null)
    .order("id")
    .limit(LOTE);
  if (lido.data.cursor) consulta = consulta.gt("id", lido.data.cursor);
  const { data, error } = await consulta;
  if (error) {
    logger.error("[ler-conversas] leitura das conversas falhou", { detalhe: error.message, requestId });
    return fail("internal_error", "Não consegui ler as conversas.", 500, { requestId });
  }

  const mensagens = data ?? [];
  const porContato = new Map<string, DadosLidos>();
  for (const m of mensagens) {
    const dados = lerDados(m.body ?? "");
    if (!temDados(dados)) continue;
    const contactId = (m.conversations as unknown as { contact_id: string }).contact_id;
    const antes = porContato.get(contactId);
    porContato.set(contactId, {
      ...antes,
      ...dados,
      modelos: [...new Set([...(antes?.modelos ?? []), ...dados.modelos])],
    });
  }

  let preenchidos = 0;
  for (const [contactId, dados] of porContato) {
    try {
      if (await preencherCliente(admin, orgId, contactId, dados)) preenchidos += 1;
    } catch (err) {
      // Um contato com problema não para os outros; rodar de novo é seguro.
      logger.warn("[ler-conversas] contato não preenchido", {
        contact_id: contactId,
        detalhe: err instanceof Error ? err.message : String(err),
        requestId,
      });
    }
  }

  if (preenchidos > 0) {
    await audit({
      organizationId: orgId,
      actorUserId: authz.user.id,
      action: "contact.updated",
      resourceType: "contacts",
      resourceId: null,
      requestId,
      metadata: { origem: "contacts.ler_conversas", preenchidos },
    });
  }
  return ok(
    {
      lidas: mensagens.length,
      preenchidos,
      cursor: mensagens.length === LOTE ? mensagens[mensagens.length - 1]!.id : null,
    },
    { requestId },
  );
}
