/**
 * /app/workshop — o Workshop da loja: baralhos de flashcards sobre como ela
 * vende, tirados das conversas reais. Todo membro joga; o baralho marcado
 * `so_gestor` a própria RLS esconde de quem não é gestor.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CabecalhoDaPagina } from "@/components/turbocrm/CabecalhoDaPagina";
import { VoltarAoInicio } from "@/components/turbocrm/VoltarAoInicio";
import { Workshop } from "@/components/turbocrm/workshop/Workshop";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import type { SecaoDoManual } from "@/lib/turbocrm/manual";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Workshop" };

export default async function WorkshopPage() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app/inbox");

  const supabase = await createClient();
  const { data } = await supabase
    .from("turbocrm_manual_secoes")
    .select("slug, titulo, resumo, corpo, so_gestor")
    .eq("organization_id", org.orgId)
    .order("ordem");

  return (
    <div className="flex flex-col gap-2">
      <div className="mx-auto w-full max-w-6xl">
        <VoltarAoInicio />
        <CabecalhoDaPagina
          titulo="Workshop"
          descricao="Cartas rápidas sobre como a Moto Line vende, tiradas das conversas reais. Abra um baralho, vire a carta e marque o que você já domina."
        />
      </div>
      <Workshop secoes={(data ?? []) as SecaoDoManual[]} />
    </div>
  );
}
