import { describe, expect, it } from "vitest";

import { calculaBucketsAtuais } from "@/lib/leads/risk-seed";
import { observaTravessias } from "@/lib/leads/risk-worker";
import { IDS_POR_LOTE } from "@/lib/supabase/em-lotes";

/**
 * O radar parou em produção quando a carteira passou de ~400 negócios: um único
 * `.in()` com todos os contatos estourava o header da resposta. O dublê recusa
 * lista grande e corta em 1000 linhas, como o PostgREST real.
 */
const ORG = "00000000-0000-4000-8000-000000000001";
const AGORA = new Date("2026-12-10T12:00:00Z");
const TOTAL = 1203;

const leads = Array.from({ length: TOTAL }, (_, n) => ({
  id: `lead-${n}`,
  stage_id: "etapa",
  contact_id: `contato-${n}`,
  last_activity_at: AGORA.toISOString(),
  created_at: AGORA.toISOString(),
}));

function adminDuble() {
  const escritas: unknown[] = [];
  const from = (tabela: string) => {
    let linhas: unknown[] =
      tabela === "crm_leads"
        ? leads
        : tabela === "crm_lead_risk_states"
          ? leads.map((l) => ({ lead_id: l.id, bucket: "em_dia" }))
          : [];
    const total = linhas.length;
    let estourou = false;
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "gt", "order", "limit"]) q[m] = () => q;
    q.in = (coluna: string, valores: unknown[]) => {
      if (valores.length > IDS_POR_LOTE) estourou = true;
      if (coluna === "lead_id") {
        linhas = linhas.filter((l) => valores.includes((l as { lead_id: string }).lead_id));
      }
      return q;
    };
    q.range = (a: number, b: number) => ((linhas = linhas.slice(a, b + 1)), q);
    q.single = async () => ({ data: { settings: {} }, error: null });
    q.upsert = async (linha: unknown) => (escritas.push(linha), { error: null });
    q.then = (ok: (v: unknown) => unknown) =>
      Promise.resolve(
        estourou
          ? { data: null, error: { message: "TypeError: fetch failed" }, count: null }
          : { data: linhas.slice(0, 1000), error: null, count: total },
      ).then(ok);
    return q;
  };
  return { admin: { from } as never, escritas };
}

describe("radar com carteira grande", () => {
  it("avalia todos os negócios, acima do limite de header e do de 1000 linhas", async () => {
    const estados = await calculaBucketsAtuais(adminDuble().admin, ORG, AGORA);
    expect(new Set(estados.map((e) => e.leadId)).size).toBe(TOTAL);
  });

  it("estado já gravado não vira travessia nova", async () => {
    const { admin, escritas } = adminDuble();
    const r = await observaTravessias(admin, ORG, AGORA);
    expect(r.avaliados).toBe(TOTAL);
    expect(r.travessias).toBe(0);
    expect(escritas).toEqual([]);
  });
});
