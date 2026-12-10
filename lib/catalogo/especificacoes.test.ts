import { describe, expect, it } from "vitest";

import { textoDaMoto } from "@/lib/catalogo/texto-do-produto";
import { produtoPatchSchema } from "@/lib/schemas/produtos";

import { comSugeridas, lerEspecificacoes, semVazias } from "./especificacoes";

describe("ficha técnica do produto", () => {
  it("o formulário mostra as sugeridas e guarda só o preenchido", () => {
    const tela = comSugeridas([
      { rotulo: "Documento", valor: "2026 pago" },
      { rotulo: "Ano", valor: "2023" },
    ]);
    expect(tela[0]).toEqual({ rotulo: "Ano", valor: "2023" });
    expect(semVazias(tela)).toEqual([
      { rotulo: "Ano", valor: "2023" },
      { rotulo: "Documento", valor: "2026 pago" },
    ]);
  });

  it("linha torta do banco não derruba a tela", () => {
    expect(lerEspecificacoes(null)).toEqual([]);
    expect(lerEspecificacoes([{ rotulo: "Ano" }, { rotulo: "Cor", valor: "Preta" }])).toEqual([
      { rotulo: "Cor", valor: "Preta" },
    ]);
  });

  it("a mensagem ao cliente leva título, preço, ficha e descrição", () => {
    const texto = textoDaMoto({
      nome: "CG 160 Titan",
      marca: "Honda",
      descricao: "Única dona.",
      preco_cents: 1590000,
      moeda: "BRL",
      especificacoes: [
        { rotulo: "Ano", valor: "2023" },
        { rotulo: "Cor", valor: "Preta" },
      ],
    });
    expect(texto.replace(/ /g, " ")).toBe(
      "*Honda CG 160 Titan*\nR$ 15.900\n\nAno: 2023\nCor: Preta\n\nÚnica dona.",
    );
  });
});

it("PATCH parcial não inventa estoque nem reativa o produto", () => {
  expect(produtoPatchSchema.parse({ preco_cents: 100 })).toEqual({ preco_cents: 100 });
});
