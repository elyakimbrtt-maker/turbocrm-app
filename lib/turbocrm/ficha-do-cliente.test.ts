import { describe, expect, it } from "vitest";

import { cpfValido, lerFicha } from "./ficha-do-cliente";

const HOJE = new Date("2026-12-03T12:00:00Z");
// CPFs de teste com dígito verificador válido (gerados, não são de ninguém).
const CPF_A = "52998224725";
const CPF_B = "11144477735";

describe("cpfValido", () => {
  it("confere os dígitos verificadores", () => {
    expect(cpfValido(CPF_A)).toBe(true);
    expect(cpfValido("52998224726")).toBe(false);
    expect(cpfValido("11111111111")).toBe(false);
  });
});

describe("lerFicha", () => {
  it("lê a ficha respondida com rótulos", () => {
    const texto = [
      "Nome completo: Fulano de Tal",
      "CPF: 529.982.247-25",
      "Data de nascimento: 07/03/1995",
      "Telefone: 91983113030",
      "Valor de entrada: 1000",
    ].join("\n");
    expect(lerFicha(texto, HOJE)).toEqual({ cpf: "529.982.247-25", data_nascimento: "1995-03-07" });
  });

  it("CPF solto, sem pontuação, e data com ano de dois dígitos", () => {
    expect(lerFicha(`${CPF_A}\n15/08/99`, HOJE)).toEqual({ cpf: "529.982.247-25", data_nascimento: "1999-08-15" });
  });

  it("dois CPFs diferentes: não escolhe nenhum", () => {
    expect(lerFicha(`CPF da minha mãe ${CPF_A}, o meu é ${CPF_B}`, HOJE).cpf).toBeUndefined();
  });

  it("número de telefone não vira CPF, e data solta não vira nascimento", () => {
    expect(lerFicha(`meu whats ${CPF_A}`, HOJE)).toEqual({});
    expect(lerFicha("posso ir dia 10/12/2026?", HOJE)).toEqual({});
  });

  it("data com rótulo de nascimento vale sem CPF; data impossível ou de criança não", () => {
    expect(lerFicha("nasci em 31-12-1988", HOJE)).toEqual({ data_nascimento: "1988-12-31" });
    expect(lerFicha("nascimento 31/02/1990", HOJE)).toEqual({});
    expect(lerFicha("nascimento 01/01/2015", HOJE)).toEqual({});
  });
});
