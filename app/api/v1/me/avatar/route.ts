/**
 * TurboCRM — a foto de perfil que a própria pessoa envia (bucket `user-avatars`,
 * migration 9909). A pasta é o id de quem está logado, nunca algo do corpo; o
 * tipo sai dos BYTES. Ordem: sobe → grava no perfil → só então apaga a antiga.
 */
import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { invalidarUsuario } from "@/lib/auth/cache-curto";
import { loadAuthUser, resolveActiveOrg } from "@/lib/auth/server";
import { baseDoStorage } from "@/lib/branding/logo";
import { extensaoDe, farejarTipo } from "@/lib/branding/logo-arquivo";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const BUCKET = "user-avatars";
const TAMANHO_MAXIMO = 512 * 1024;

/** O caminho do arquivo antigo, só se for do bucket E da pasta desta pessoa. */
function caminhoDaPessoa(url: string | null, userId: string): string | null {
  const marca = `/storage/v1/object/public/${BUCKET}/${userId}/`;
  const nome = url?.split(marca)[1];
  return nome && /^[a-z0-9-]+\.(png|jpg)$/.test(nome) ? `${userId}/${nome}` : null;
}

async function trocar(arquivo: File | null): Promise<Response> {
  const requestId = randomUUID();
  const user = await loadAuthUser();
  if (!user) return fail("unauthenticated", "Faça login.", 401, { requestId });

  const limite = await checkRateLimit(`avatar:${user.id}`, 10, 300);
  if (!limite.allowed) {
    return fail("rate_limited", "Muitas trocas de foto seguidas. Tente em alguns minutos.", 429, {
      requestId,
    });
  }

  const storage = createAdminClient().storage.from(BUCKET);
  let caminho: string | null = null;
  let url: string | null = null;

  if (arquivo) {
    if (arquivo.size > TAMANHO_MAXIMO) {
      return fail("payload_too_large", "A foto precisa ter até 512 KB.", 413, { requestId });
    }
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const tipo = farejarTipo(bytes);
    if (!tipo) return fail("unsupported_media_type", "Envie uma foto JPG ou PNG.", 415, { requestId });

    caminho = `${user.id}/${randomUUID()}.${extensaoDe(tipo)}`;
    const { error } = await storage.upload(caminho, bytes, { contentType: tipo });
    if (error) {
      logger.error("[me/avatar] upload falhou", { detalhe: error.message });
      return fail("internal_error", "Não foi possível enviar a foto.", 500, { requestId });
    }
    url = `${baseDoStorage().replace(/\/+$/, "")}/storage/v1/object/public/${BUCKET}/${caminho}`;
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { avatar_url: url } });
  invalidarUsuario(user.id);
  if (error) {
    logger.error("[me/avatar] gravação no perfil falhou", { detalhe: error.message });
    if (caminho) await storage.remove([caminho]);
    return fail("internal_error", "Não foi possível salvar a foto.", 500, { requestId });
  }

  const antigo = caminhoDaPessoa(user.avatar_url, user.id);
  if (antigo) await storage.remove([antigo]);

  const org = await resolveActiveOrg(user);
  await audit({
    action: "profile.updated",
    actorUserId: user.id,
    organizationId: org?.orgId ?? null,
    resourceType: "user",
    resourceId: user.id,
    requestId,
    metadata: { avatar: arquivo ? "enviado" : "removido" },
  });

  return ok({ avatar_url: url }, { requestId });
}

export async function POST(req: NextRequest): Promise<Response> {
  const negado = await requireSupportWrite();
  if (negado) return negado;
  const arquivo = (await req.formData().catch(() => null))?.get("file");
  if (!(arquivo instanceof File)) return fail("validation_failed", "Campo 'file' obrigatório.", 422);
  return trocar(arquivo);
}

export async function DELETE(): Promise<Response> {
  const negado = await requireSupportWrite();
  if (negado) return negado;
  return trocar(null);
}
