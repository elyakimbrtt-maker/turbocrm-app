import { describe, expect, it } from "vitest";

import { cartasDoCorpo, iconeETitulo, nivel, partesComNegrito } from "./manual";

describe("cartasDoCorpo", () => {
  it("cada ## abre uma carta, com verso de parágrafo, lista, fala e cuidado", () => {
    const corpo = [
      "texto solto antes da primeira carta",
      "## Qual a regra de ouro?",
      "Responda rápido.",
      "Em até 5 minutos.",
      "",
      "- CPF",
      "- data de nascimento",
      "## O que mandar?",
      "> Oi, aqui é da Moto Line!",
      "> Qual moto você procura?",
      "! Não prometa aprovação.",
    ].join("\r\n");
    expect(cartasDoCorpo(corpo)).toEqual([
      {
        frente: "Qual a regra de ouro?",
        verso: [
          { tipo: "paragrafo", texto: "Responda rápido. Em até 5 minutos." },
          { tipo: "lista", itens: ["CPF", "data de nascimento"] },
        ],
      },
      {
        frente: "O que mandar?",
        verso: [
          { tipo: "fala", texto: "Oi, aqui é da Moto Line!\nQual moto você procura?" },
          { tipo: "cuidado", texto: "Não prometa aprovação." },
        ],
      },
    ]);
  });

  it("sem ## não há carta, e hífen no meio da frase não é lista", () => {
    expect(cartasDoCorpo("")).toEqual([]);
    expect(cartasDoCorpo("só texto")).toEqual([]);
    expect(cartasDoCorpo("## A\nFan 160 - a mais pedida")[0]?.verso).toEqual([
      { tipo: "paragrafo", texto: "Fan 160 - a mais pedida" },
    ]);
  });
});

describe("iconeETitulo, nivel e negrito", () => {
  it("separa o emoji do título", () => {
    expect(iconeETitulo("🏆 Quem vende mais")).toEqual(["🏆", "Quem vende mais"]);
    expect(iconeETitulo("⚠️ Onde perdemos")).toEqual(["⚠️", "Onde perdemos"]);
    expect(iconeETitulo("Sem emoji")).toEqual([null, "Sem emoji"]);
  });

  it("nível sobe com a fração dominada", () => {
    expect(nivel(0, 10)).toBe("Novato");
    expect(nivel(3, 10)).toBe("Aprendiz");
    expect(nivel(6, 10)).toBe("Consultor");
    expect(nivel(9, 10)).toBe("Pro");
    expect(nivel(10, 10)).toBe("Lenda");
    expect(nivel(0, 0)).toBe("Novato");
  });

  it("negrito alterna nas partes ímpares", () => {
    expect(partesComNegrito("a **b** c")).toEqual(["a ", "b", " c"]);
  });
});
