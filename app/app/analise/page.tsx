import type { Metadata } from "next";
import { NavHub } from "@/components/shell/NavHub";
import { CabecalhoDaPagina } from "@/components/turbocrm/CabecalhoDaPagina";
import { PainelDeRelatorios } from "@/components/turbocrm/relatorio/PainelDeRelatorios";
import { VoltarAoInicio } from "@/components/turbocrm/VoltarAoInicio";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Relatórios" };

/**
 * Hub da Análise.
 *
 * Terceira vez que a mesma promessa é paga: o comentário de densidade do
 * `Sidebar.tsx` diz que grupo SEM hub que passa de quatro telas ganha um hub —
 * não mais alguns pixels de padding raspados. Atividades (PR #583) foi a quinta
 * tela do grupo e a dobra de 1280×900 estourou em 13px (`scrollHeight` 776
 * contra 763 de altura visível, com o "Audit Log" 13px abaixo da caixa da
 * `<nav>`). Nenhum valor de `Sidebar.tsx` mudou por causa disto.
 *
 * O sidebar fica com o que se pergunta toda semana (Desempenho, Meta Ads,
 * Atividades); o que se visita de propósito (Evolução da IA, Audit Log) fica
 * aqui. As duas seções são essa régua escrita por extenso — e, como nos outros
 * hubs, esta tela é INVENTÁRIO: lista as cinco, inclusive as que continuam no
 * menu.
 *
 * Passa `locale` (o padrão do `NavHub` é pt-BR): quem escolheu espanhol lê o
 * título, o subtítulo e as seções em espanhol, e não uma tela meio traduzida.
 *
 * TurboCRM: em cima, o relatório do mês (o cartão do Início abre aqui). O
 * inventário continua embaixo, como "Outros relatórios".
 */
export default async function AnaliseHubPage({
  searchParams,
}: {
  searchParams: Promise<{ consultor?: string }>;
}) {
  const { consultor } = await searchParams;
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  const idioma = user.idioma;

  const veNumeros = !!activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent;

  return (
    <div className="flex flex-col">
      <div className="px-4 pt-4 sm:px-6">
        <VoltarAoInicio />
        {veNumeros && (
          <>
            <CabecalhoDaPagina titulo="Relatórios" />
            <PainelDeRelatorios consultorInicial={consultor ?? null} />
          </>
        )}
      </div>
      <NavHub
        group="analise"
        isPlatformAdmin={user.is_platform_admin && !user.support}
        role={activeOrg?.role ?? null}
        interfaceSettings={activeOrg?.interface_settings}
        modulosLigados={await modulosLigados(createAdminClient())}
        title={traduzir("Outros relatórios", idioma)}
        subtitle=""
        locale={idioma}
      />
    </div>
  );
}
