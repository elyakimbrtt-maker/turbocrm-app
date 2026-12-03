/**
 * /app/manual — o manual de atendimento da loja. Todo membro lê; a seção
 * marcada `so_gestor` a própria RLS esconde de quem não é gestor.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CabecalhoDaPagina } from "@/components/turbocrm/CabecalhoDaPagina";
import { ManualDeAtendimento } from "@/components/turbocrm/manual/ManualDeAtendimento";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import type { SecaoDoManual } from "@/lib/turbocrm/manual";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Manual de atendimento" };

export default async function ManualPage() {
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
        <CabecalhoDaPagina
          titulo="Manual de atendimento"
          descricao="Como a loja atende, o que o cliente pergunta e o que funciona — tirado das conversas reais."
          secao="Equipe"
        />
      </div>
      <ManualDeAtendimento secoes={(data ?? []) as SecaoDoManual[]} />
    </div>
  );
}
