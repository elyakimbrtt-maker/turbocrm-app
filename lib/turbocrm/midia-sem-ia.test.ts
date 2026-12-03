import { describe, expect, it } from "vitest";

import { podeLerComIa } from "./midia-sem-ia";

describe("podeLerComIa", () => {
  it("foto e documento só com a liberação explícita", () => {
    expect(podeLerComIa("image", {})).toBe(false);
    expect(podeLerComIa("document", null)).toBe(false);
    expect(podeLerComIa("image", { turbocrm: { ler_imagens_com_ia: "true" } })).toBe(false);
    expect(podeLerComIa("image", { turbocrm: { ler_imagens_com_ia: true } })).toBe(true);
  });

  it("áudio e vídeo não dependem da liberação", () => {
    expect(podeLerComIa("audio", {})).toBe(true);
    expect(podeLerComIa("video", null)).toBe(true);
  });
});
