/**
 * GET /api/v1/relatorio?mes=AAAA-MM&consultor=uuid — o relatório do mês ao lado
 * do mês anterior até o mesmo dia.
 *
 * Consultor recebe SÓ os próprios números, peça o que pedir; gestor vê a equipe
 * e pode escolher uma pessoa. A empresa é a da SESSÃO.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { ROLE_RANK } from "@/lib/auth/types";
import { fusoDaEmpresa } from "@/lib/turbocrm/painel";
import { janelasDoRelatorio } from "@/lib/turbocrm/periodos";
import { comPessoas, relatorio, type RespostaDoRelatorio } from "@/lib/turbocrm/relatorio";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "relatorio" });
  if (!authz.ok) return authz.response;

  const params = new URL(req.url).searchParams;
  const fuso = fusoDaEmpresa(authz.org.timezone);
  const j = janelasDoRelatorio(params.get("mes"), fuso);
  const consultor = z.string().uuid().nullable().safeParse(params.get("consultor"));
  if (!j || !consultor.success)
    return fail("validation_failed", "Escolha um mês e um consultor válidos.", 422, { requestId });

  const veEquipe = ROLE_RANK[authz.org.role] >= ROLE_RANK.manager;
  const pessoa = veEquipe ? consultor.data : authz.user.id;
  const org = authz.org.orgId;
  const [atual, anterior, equipe] = await Promise.all([
    relatorio(org, pessoa, j.atual, fuso),
    relatorio(org, pessoa, j.anterior, fuso),
    // Com uma pessoa escolhida, a tabela e o seletor continuam com a equipe toda.
    veEquipe && pessoa ? relatorio(org, null, j.atual, fuso) : null,
  ]);
  if (!atual || !anterior || (veEquipe && pessoa && !equipe)) {
    return fail("internal_error", "Não consegui montar o relatório.", 500, { requestId });
  }

  const corpo: RespostaDoRelatorio = {
    mes: j.mes,
    mes_anterior: j.mesAnterior,
    ate_o_dia: j.ateODia,
    eh_mes_atual: j.ehMesAtual,
    ve_equipe: veEquipe,
    atual,
    anterior,
    equipe: veEquipe ? await comPessoas((equipe ?? atual).consultores) : [],
  };
  return ok(corpo, { requestId });
}
