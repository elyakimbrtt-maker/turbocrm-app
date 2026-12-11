import { describe, expect, it, vi } from "vitest";

import { runModelCall } from "@/lib/agent-engine/edge/llm/run-model-call";
import { casarPorNome, instrucoes, lerPedido, motosQueCasam } from "./assistente";

vi.mock("@/lib/agent-engine/edge/llm/run-model-call", () => ({ runModelCall: vi.fn(), tool: (t: unknown) => t }));

const contexto = { nome: "Ana", idioma: "pt-BR", agora: "quinta-feira, 2026-12-10 14:30", etapas: ["FOLLOW-UP"], telas: [] };
const pedir = () =>
  lerPedido({ falas: [{ de: "pessoa", texto: "oi" }], contexto, pool: {} as never, cfg: {} as never, tenantId: "o" });

describe("motosQueCasam", () => {
  const existentes = ["CG 160 Titan, Biz", "CG 160", "cg titan 160 2019", "Biz", "Pop 110i", null, "Fazer FZ25"];
  it("a família inteira responde ao modelo base", () => {
    expect(motosQueCasam(["Honda CG 160"], existentes)).toEqual(["CG 160 Titan", "CG 160", "cg titan 160 2019"]);
  });
  it("o modelo específico não traz os irmãos", () => {
    expect(motosQueCasam(["titan"], existentes)).toEqual(["CG 160 Titan", "cg titan 160 2019"]);
  });
  it("moto que ninguém quer devolve vazio, nunca tudo", () => {
    expect(motosQueCasam(["Hornet"], existentes)).toEqual([]);
    expect(motosQueCasam(["!!"], existentes)).toEqual([]);
  });
});

describe("casarPorNome", () => {
  const equipe = [{ n: "Clareana Pinto" }, { n: "Ana Lúcia" }, { n: null }];
  it("ignora acento e caixa, e casa palavra inteira", () => {
    expect(casarPorNome(equipe, (e) => e.n, "ana lucia")).toHaveLength(1);
    expect(casarPorNome(equipe, (e) => e.n, "ana")).toEqual([{ n: "Ana Lúcia" }]);
    expect(casarPorNome(equipe, (e) => e.n, " ")).toEqual([]);
  });
});

describe("lerPedido", () => {
  it("aproveita a resposta em texto quando o modelo não chama a ferramenta", async () => {
    vi.mocked(runModelCall).mockResolvedValue({ result: { toolCalls: [], text: "Oi!" } } as never);
    expect(await pedir()).toMatchObject({ acao: "responder", resposta: "Oi!" });
  });
  it("formato inesperado sem texto vira null", async () => {
    vi.mocked(runModelCall).mockResolvedValue({
      result: { toolCalls: [{ toolName: "agir", input: { acao: "apagar_tudo" } }], text: "" },
    } as never);
    expect(await pedir()).toBeNull();
  });
  it("campo auxiliar ausente ou torto não derruba o pedido", async () => {
    vi.mocked(runModelCall).mockResolvedValue({
      result: { toolCalls: [{ toolName: "agir", input: { acao: "criar_tarefa", titulo: "Conferir o caixa", credito: "", quando: "2026-12-11T10:00" } }], text: "" },
    } as never);
    expect(await pedir()).toMatchObject({ acao: "criar_tarefa", titulo: "Conferir o caixa", credito: null, resposta: "", quando: "2026-12-11T10:00" });
  });
  it("chamada ilegível ganha uma segunda leitura", async () => {
    vi.mocked(runModelCall)
      .mockResolvedValueOnce({ result: { toolCalls: [{ toolName: "agir", input: "{acao" }], text: "" } } as never)
      .mockResolvedValueOnce({ result: { toolCalls: [], text: "Oi!" } } as never);
    expect(await pedir()).toMatchObject({ resposta: "Oi!" });
  });
  it("as instruções levam as etapas e as telas", () => {
    expect(instrucoes(contexto)).toContain("FOLLOW-UP");
  });
});
