/**
 * GET/POST /api/v1/cron/noticias-do-dia — o robô de notícias do feed
 * (TurboCRM). Publica uma vez por dia, em cada empresa ativa, as manchetes do
 * mercado de motos e de juros/economia (`lib/turbocrm/noticias.ts`).
 *
 * O agendador da VPS roda a imagem oficial, que não conhece esta rota; a
 * chamada sai do cron do host às 8h de Belém (`/root/noticias-do-dia.sh`).
 * Chamada repetida no mesmo dia não publica de novo.
 */
import { NextResponse, type NextRequest } from "next/server";

import { autorizaCron } from "@/lib/auth/cron-auth";
import { idsDeOrgsParadas } from "@/lib/organizacao/operante";
import { createAdminClient } from "@/lib/supabase/admin";
import { FUSO_PADRAO, fusoValido } from "@/lib/tempo/fusos";
import { MARCA_DO_ROBO, montarPostDoDia } from "@/lib/turbocrm/noticias";

export const dynamic = "force-dynamic";

/** Meia-noite de hoje no fuso da empresa, em UTC. */
function inicioDoDia(fuso: string, agora: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: fuso,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(agora)
      .map((x) => [x.type, x.value]),
  );
  const decorrido = (Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second)) * 1000;
  return new Date(Math.floor(agora.getTime() / 1000) * 1000 - decorrido).toISOString();
}

async function executar(req: NextRequest): Promise<Response> {
  if (!autorizaCron(req)) {
    return NextResponse.json({ error: { code: "unauthenticated", message: "cron secret inválido" } }, { status: 401 });
  }
  const admin = createAdminClient();
  const { data: orgs, error } = await admin.from("organizations").select("id, timezone");
  if (error) return NextResponse.json({ error: { code: "db", message: error.message } }, { status: 500 });
  // Organização parada (suspensa, redigida, arquivada) não recebe post.
  const paradas = new Set(await idsDeOrgsParadas(admin));

  const agora = new Date();
  let texto: string | null | undefined;
  let publicadas = 0;
  for (const org of orgs ?? []) {
    if (paradas.has(org.id)) continue;
    const fuso = org.timezone && fusoValido(org.timezone) ? org.timezone : FUSO_PADRAO;
    const { count } = await admin
      .from("turbocrm_feed_posts")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org.id)
      .is("author_user_id", null)
      // Post apagado pela tela não conta: o gestor apaga e o robô pode publicar de novo.
      .is("deleted_at", null)
      .like("body", `${MARCA_DO_ROBO}%`)
      .gte("created_at", inicioDoDia(fuso, agora));
    if ((count ?? 0) > 0) continue;
    // Uma busca no Google para todas as empresas da rodada.
    if (texto === undefined) texto = await montarPostDoDia();
    if (!texto) break;
    const { error: erro } = await admin
      .from("turbocrm_feed_posts")
      .insert({ organization_id: org.id, author_user_id: null, kind: "post", body: texto });
    if (!erro) publicadas++;
  }
  return NextResponse.json({ data: { empresas: orgs?.length ?? 0, publicadas, sem_noticias: texto === null } });
}

export async function GET(req: NextRequest): Promise<Response> {
  return executar(req);
}

export async function POST(req: NextRequest): Promise<Response> {
  return executar(req);
}
