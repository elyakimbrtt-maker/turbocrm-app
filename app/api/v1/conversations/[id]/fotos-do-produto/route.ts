import { requireSupportWrite } from "@/lib/impersonate/support";
/**
 * POST /api/v1/conversations/[id]/fotos-do-produto — TurboCRM: o consultor
 * oferece uma moto do estoque. Copia as fotos do catálogo para a pasta da
 * conversa (a mesma cópia que o agente de IA usa) e devolve os caminhos e o
 * texto de apresentação. O ENVIO segue pelo `POST /api/v1/messages` de sempre,
 * com o mesmo anti-ban, auditoria e status — esta rota não manda nada sozinha.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { resolveAuthDual } from "@/lib/api/auth-dual";
import { IDIOMA_PADRAO } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";
import { fotoPertenceAoProduto, mimeDaFoto } from "@/lib/catalogo/fotos";
import { copiarFotoNoStorage } from "@/lib/agent-engine/agent/fotos-do-produto";
import { formatValorDoNegocio } from "@/lib/money";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

interface RouteCtx {
  params: Promise<{ id: string }>;
}

const corpoSchema = z.object({ product_id: z.string().uuid() });

/** Nome, preço e descrição — o texto que vai de legenda na primeira foto. */
export function textoDaMoto(p: {
  nome: string;
  marca: string | null;
  descricao: string | null;
  preco_cents: number | null;
  moeda: string | null;
}): string {
  const titulo = [p.marca, p.nome].filter(Boolean).join(" ");
  const preco =
    p.preco_cents != null ? formatValorDoNegocio(p.preco_cents, p.moeda ?? "BRL", { semCentavos: true }) : null;
  return [`*${titulo}*`, preco, p.descricao?.trim()].filter(Boolean).join("\n");
}

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const { id: conversationId } = await ctx.params;
  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "conversation_media",
    role: "agent",
    scope: "mcp:write",
  });
  if (!authz.ok) return authz.response;
  const t = (texto: string) => traduzir(texto, authz.idioma ?? IDIOMA_PADRAO);
  const orgId = authz.organizationId;
  const supabase = authz.supabase;

  const corpo = corpoSchema.safeParse(await req.json().catch(() => null));
  if (!corpo.success) return fail("validation_failed", t("Produto inválido."), 422, { requestId });

  const { data: conv } = await supabase
    .from("conversations")
    .select("id")
    .eq("id", conversationId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!conv) return fail("not_found", t("Conversa não encontrada."), 404, { requestId });

  const { data: produto } = await supabase
    .from("catalog_products")
    .select("id, nome, marca, descricao, preco_cents, moeda, fotos")
    .eq("id", corpo.data.product_id)
    .eq("organization_id", orgId)
    .eq("ativo", true)
    .maybeSingle();
  if (!produto) return fail("not_found", t("Produto não encontrado."), 404, { requestId });

  // Só foto que é DESTE produto: a cópia é por service role.
  const copiar = copiarFotoNoStorage(logger);
  const fotos: Array<{ storage_path: string; mime: string }> = [];
  for (const origem of (produto.fotos ?? []).filter((c: string) => fotoPertenceAoProduto(c, orgId, produto.id))) {
    const destino = `${orgId}/${conversationId}/catalogo-${origem.split("/").pop()}`;
    if (await copiar(origem, destino)) fotos.push({ storage_path: destino, mime: mimeDaFoto(origem) });
  }

  return ok({ texto: textoDaMoto(produto), fotos }, { requestId });
}
