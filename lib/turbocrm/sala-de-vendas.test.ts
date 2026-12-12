import { describe, expect, it } from "vitest";

import { telaDaSalaAberta } from "./sala-de-vendas";

describe("telaDaSalaAberta", () => {
  it("reconhece cada tela da sala, inclusive o funil aberto pelo id", () => {
    expect(telaDaSalaAberta("/app/pipelines/abc")).toBe("/app/kanban");
    expect(telaDaSalaAberta("/app/inbox")).toBe("/app/inbox");
    expect(telaDaSalaAberta("/app/contacts/abc")).toBe("/app/contacts");
  });
  it("não confunde telas de fora", () => {
    expect(telaDaSalaAberta("/app/inicio")).toBeNull();
    expect(telaDaSalaAberta("/app/products-antigos")).toBeNull();
  });
});
