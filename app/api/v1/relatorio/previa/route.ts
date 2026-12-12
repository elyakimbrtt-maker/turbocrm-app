/**
 * GET /api/v1/relatorio/previa — os cinco números do card Relatórios do Início:
 * leads de hoje, clientes aguardando agora e, no mês, crédito e vendas.
 *
 * Consultor recebe os próprios; gestor, a soma e uma linha por consultor.
 */
import { randomUUID } from "node:crypto";

import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { ROLE_RANK } from "@/lib/auth/types";
import { fusoDaEmpresa } from "@/lib/turbocrm/painel";
import { janelas } from "@/lib/turbocrm/periodos";
import {
  comPessoas,
  relatorio,
  type NumerosDoConsultor,
  type PreviaDoRelatorio,
} from "@/lib/turbocrm/relatorio";

export const dynamic = "force-dynamic";

const previa = (mes: NumerosDoConsultor, hoje: NumerosDoConsultor | undefined) => ({
  leads_hoje: hoje?.leads ?? 0,
  aguardando: mes.aguardando,
  aprovados: mes.aprovados,
  negados: mes.negados,
  vendas: mes.vendas,
});

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "relatorio" });
  if (!authz.ok) return authz.response;

  const fuso = fusoDaEmpresa(authz.org.timezone);
  const j = janelas("mes", fuso);
  const veEquipe = ROLE_RANK[authz.org.role] >= ROLE_RANK.manager;
  const pessoa = veEquipe ? null : authz.user.id;
  const [mes, hoje] = await Promise.all([
    relatorio(authz.org.orgId, pessoa, { de: j.mesDe, ate: j.mesAte }, fuso),
    relatorio(authz.org.orgId, pessoa, { de: j.diaDe, ate: j.diaAte }, fuso),
  ]);
  if (!mes || !hoje)
    return fail("internal_error", "Não consegui montar a prévia.", 500, { requestId });

  const deHoje = new Map(hoje.consultores.map((c) => [c.user_id, c]));
  const corpo: PreviaDoRelatorio = {
    ve_equipe: veEquipe,
    total: previa(mes.resumo, hoje.resumo),
    equipe: veEquipe
      ? (await comPessoas(mes.consultores)).map((c) => ({
          user_id: c.user_id,
          nome: c.pessoa.nome,
          ...previa(c, deHoje.get(c.user_id)),
        }))
      : [],
  };
  return ok(corpo, { requestId });
}
