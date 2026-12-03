import { describe, expect, it } from "vitest";

import { blocosDoCorpo, partesComNegrito } from "./manual";

describe("blocosDoCorpo", () => {
  it("separa subtítulo, parágrafo, lista, fala e cuidado", () => {
    const corpo = [
      "## Primeiro contato",
      "Responda rápido.",
      "Em até 5 minutos.",
      "",
      "- CPF",
      "- data de nascimento",
      "> Oi, aqui é da Moto Line!",
      "> Qual moto você procura?",
      "! Não prometa aprovação.",
    ].join("\r\n");
    expect(blocosDoCorpo(corpo)).toEqual([
      { tipo: "subtitulo", texto: "Primeiro contato" },
      { tipo: "paragrafo", texto: "Responda rápido. Em até 5 minutos." },
      { tipo: "lista", itens: ["CPF", "data de nascimento"] },
      { tipo: "fala", texto: "Oi, aqui é da Moto Line!\nQual moto você procura?" },
      { tipo: "cuidado", texto: "Não prometa aprovação." },
    ]);
  });

  it("texto vazio não vira bloco, e hífen no meio da frase não é lista", () => {
    expect(blocosDoCorpo("")).toEqual([]);
    expect(blocosDoCorpo("Fan 160 - a mais pedida")).toEqual([
      { tipo: "paragrafo", texto: "Fan 160 - a mais pedida" },
    ]);
  });

  it("negrito alterna nas partes ímpares", () => {
    expect(partesComNegrito("a **b** c")).toEqual(["a ", "b", " c"]);
  });
});
