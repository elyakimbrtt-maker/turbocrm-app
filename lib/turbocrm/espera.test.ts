import { describe, expect, it } from "vitest";

import { mudanca, textoDaEspera } from "./espera";

const t = (s: string) => s;

describe("textoDaEspera", () => {
  it("fala o tempo como gente", () => {
    expect([null, 20, 377, 3600, 12_000, 259_200].map((s) => textoDaEspera(s, t))).toEqual([
      "—",
      "menos de 1 min",
      "6 min",
      "1 h",
      "3 h 20 min",
      "3 dias",
    ]);
  });
});

describe("mudanca", () => {
  it("só compara quando o mês anterior tem número", () => {
    expect([mudanca(142, 100), mudanca(50, 100), mudanca(5, 0), mudanca(null, 10)]).toEqual([
      42,
      -50,
      null,
      null,
    ]);
  });
});
