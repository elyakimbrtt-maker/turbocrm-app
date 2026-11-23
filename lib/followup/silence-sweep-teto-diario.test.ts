import { describe, expect, it, vi } from "vitest";

import { runSilenceSweep, type SilenceSweepDb } from "./silence-sweep";

/**
 * TurboCRM: teto diário por responsável. Com o número por QR, o fluxo de
 * silêncio não pode começar dezenas de contatos de uma vez: cada responsável
 * recebe no máximo N por 24 h, e os primeiros envios saem espaçados.
 */
const AGORA = new Date("2026-11-23T12:00:00Z");

function fakeDb(opts: {
  contatos: string[];
  donos: Record<string, string>;
  jaInscritos?: string[];
  teto?: number;
  semMetodos?: boolean;
  insert: SilenceSweepDb["insertEnrollment"];
}): SilenceSweepDb {
  const base: SilenceSweepDb = {
    loadActiveSilencePointers: async () => [
      {
        id: "p-1",
        organization_id: "org-1",
        active_version_id: "v-1",
        threshold_minutes: 4320,
        segments: [],
        teto_diario_por_responsavel: opts.teto ?? 2,
      },
    ],
    loadSilentContactIds: async () => opts.contatos,
    loadContatosComRetornoVivo: async () => new Set<string>(),
    loadEncerramentosDoFluxo: async () => new Map(),
    loadContatosComPessoaNoComando: async () => new Set<string>(),
    loadContatosComInscricaoViva: async () => new Set<string>(),
    loadTriggerNode: async () => ({ id: "t-1", pedeAgente: false }),
    loadContactIdsEmCooldown: async () => new Set<string>(),
    insertEnrollment: opts.insert,
  };
  if (opts.semMetodos) return base;
  return {
    ...base,
    loadContatosInscritosDesde: async () => opts.jaInscritos ?? [],
    loadResponsaveisDosContatos: async (_org, ids) =>
      new Map(ids.filter((id) => opts.donos[id]).map((id) => [id, opts.donos[id]!])),
  };
}

const DEPS = {
  gateDb: { loadEnabledPublishedFollowupAgents: async () => [] },
  clock: () => AGORA,
};

describe("runSilenceSweep — teto diário por responsável", () => {
  it("cada responsável recebe no máximo o teto; sem responsável divide uma cota", async () => {
    const insert = vi.fn<SilenceSweepDb["insertEnrollment"]>(async () => ({ inserted: true }));
    const db = fakeDb({
      contatos: ["a1", "a2", "a3", "b1", "x1", "x2", "x3"],
      donos: { a1: "ana", a2: "ana", a3: "ana", b1: "bia" },
      insert,
    });

    const s = await runSilenceSweep({ db, ...DEPS });

    expect(s.enrolled).toBe(5); // ana 2, bia 1, sem responsável 2
    expect(s.skipped_teto_diario).toBe(2);
    expect(insert.mock.calls.map((c) => c[0].contact_id)).toEqual(["a1", "a2", "b1", "x1", "x2"]);
  });

  it("conta quem o fluxo já começou nas últimas 24 h", async () => {
    const insert = vi.fn<SilenceSweepDb["insertEnrollment"]>(async () => ({ inserted: true }));
    const db = fakeDb({
      contatos: ["a2", "a3"],
      donos: { a1: "ana", a2: "ana", a3: "ana" },
      jaInscritos: ["a1"],
      insert,
    });

    const s = await runSilenceSweep({ db, ...DEPS });

    expect(s.enrolled).toBe(1);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ contact_id: "a2" }));
  });

  it("espaça o primeiro passo de 3 em 3 minutos", async () => {
    const insert = vi.fn<SilenceSweepDb["insertEnrollment"]>(async () => ({ inserted: true }));
    const db = fakeDb({ contatos: ["a1", "b1", "c1"], donos: { a1: "ana", b1: "bia", c1: "caio" }, insert });

    await runSilenceSweep({ db, ...DEPS });

    const horarios = insert.mock.calls.map((c) => Date.parse(c[0].next_eval_at) - AGORA.getTime());
    expect(horarios).toEqual([0, 3 * 60_000, 6 * 60_000]);
  });

  it("sem como contar (adaptador sem os métodos), ninguém entra", async () => {
    const insert = vi.fn<SilenceSweepDb["insertEnrollment"]>(async () => ({ inserted: true }));
    const db = fakeDb({ contatos: ["a1"], donos: { a1: "ana" }, semMetodos: true, insert });

    const s = await runSilenceSweep({ db, ...DEPS });

    expect(s.enrolled).toBe(0);
    expect(s.skipped_teto_diario).toBe(1);
    expect(insert).not.toHaveBeenCalled();
  });
});
