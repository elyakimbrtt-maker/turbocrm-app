import { describe, expect, it } from "vitest";

import { applyFilters, filtersFromParams, filtersToParams, type LeadFilters } from "@/lib/kanban/filters";
import type { Lead } from "@/lib/types/leads";

const lead = (id: string, extra: Partial<Lead>): Lead =>
  ({ id, title: id, status: "open", tags: [], created_at: "2026-10-15T12:00:00Z", ...extra }) as Lead;

const LEADS = [
  lead("nov", { contact_credito: "aprovado", contact_credito_em: "2026-11-10T12:00:00Z", contact_moto: "Biz, CG 160" }),
  lead("dez", { contact_credito: "aprovado", contact_credito_em: "2026-12-02T12:00:00Z", contact_moto: "Pop 110i" }),
  lead("neg", { contact_credito: "negativado", contact_credito_em: "2026-11-20T12:00:00Z" }),
  lead("ganho", { status: "won", closed_at: "2026-12-05T12:00:00Z" }),
];
const ids = (f: LeadFilters) => applyFilters(LEADS, f).map((l) => l.id);

describe("crédito, moto e mês no Pipeline", () => {
  it("com crédito, o mês é o da decisão e não o da entrada", () => {
    expect(ids({ credito: "aprovado" })).toEqual(["nov", "dez"]);
    expect(ids({ credito: "aprovado", mes: "2026-11" })).toEqual(["nov"]);
    expect(ids({ credito: "aprovado", mes: "2026-10" })).toEqual([]);
  });

  it("sem crédito, o mês é o da entrada; em ganhos, o do fechamento", () => {
    expect(ids({ mes: "2026-10" })).toHaveLength(4);
    expect(ids({ status: "won", mes: "2026-12" })).toEqual(["ganho"]);
  });

  it("com várias motos, basta o cliente querer uma", () => {
    expect(ids({ motos: ["CG 160", "Pop 110i"] })).toEqual(["nov", "dez"]);
  });

  it("sobrevive ao endereço da página e ignora valor inventado", () => {
    const f: LeadFilters = { credito: "negativado", motos: ["Biz", "CG 160"], mes: "2026-11" };
    expect(filtersFromParams(new URLSearchParams(filtersToParams(f)))).toMatchObject(f);
    expect(filtersFromParams(new URLSearchParams("credito=x&mes=ontem"))).not.toHaveProperty("mes");
  });
});
