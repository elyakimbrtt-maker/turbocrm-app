/**
 * /app/inicio — a página Início do TurboCRM: ranking de vendas do mês e o feed
 * interno da equipe. É para onde `/app` leva quem pertence a uma empresa.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { fusoUtilizavel } from "@/lib/tempo/fusos";
import { compromissosDeHoje, limitesDoDia } from "@/lib/turbocrm/compromissos-de-hoje";
import { CabecalhoDaPagina } from "@/components/turbocrm/CabecalhoDaPagina";
import { PaginaInicial } from "@/components/turbocrm/inicio/PaginaInicial";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Início" };

export default async function InicioPage() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app/inbox");

  const primeiroNome = (user.full_name ?? "").trim().split(/\s+/)[0] || null;
  // A hora da loja, não a do servidor (a VPS roda em UTC).
  const agora = new Date();
  const fuso = fusoUtilizavel(org.timezone);
  const hora = Number(
    new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: fuso,
    }).format(agora),
  );
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";

  const { de, ate, dia } = limitesDoDia(agora, fuso);
  const compromissos = await compromissosDeHoje(await createClient(), { orgId: org.orgId, userId: user.id, de, ate });

  return (
    <div className="flex flex-col gap-2">
      <div className="mx-auto w-full max-w-6xl">
        <CabecalhoDaPagina
          titulo={primeiroNome ? `${saudacao}, ${primeiroNome}` : saudacao}
          descricao="O que está acontecendo na loja hoje."
        />
      </div>
      <PaginaInicial hoje={{ dia, compromissos }} />
    </div>
  );
}
