import { describe, expect, it } from "vitest";

import { isValidCnpj, lerDocumento, mascararDocumento, mascararTelefone } from "./documento";

describe("documento do cadastro rápido", () => {
  it("confere CNPJ pelo dígito verificador", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("11111111111111")).toBe(false);
  });

  it("classifica CPF, CNPJ, vazio e inválido", () => {
    expect(lerDocumento("529.982.247-25")).toEqual({ tipo: "cpf", digitos: "52998224725" });
    expect(lerDocumento("11222333000181")).toEqual({ tipo: "cnpj", digitos: "11222333000181" });
    expect(lerDocumento("")).toEqual({ tipo: "vazio" });
    expect(lerDocumento("529.982.247-26").tipo).toBe("invalido");
    expect(lerDocumento("1234").tipo).toBe("invalido");
  });

  it("mascara enquanto digita", () => {
    expect(mascararDocumento("52998224725")).toBe("529.982.247-25");
    expect(mascararDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(mascararDocumento("5299")).toBe("529.9");
    expect(mascararTelefone("91988887777")).toBe("(91) 98888-7777");
    expect(mascararTelefone("9132221111")).toBe("(91) 3222-1111");
  });
});
