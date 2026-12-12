import { describe, expect, it } from "vitest";

import { limitesDoDia } from "./compromissos-de-hoje";

describe("limitesDoDia", () => {
  it("usa o dia da loja, não o do servidor em UTC", () => {
    // 01:30 UTC do dia 1º ainda é 22:30 do dia 31 em Belém.
    const r = limitesDoDia(new Date("2027-01-01T01:30:00Z"), "America/Belem");
    expect(r.dia).toBe(31);
    expect(r.de.toISOString()).toBe("2026-12-31T03:00:00.000Z");
    expect(r.ate.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });
});
