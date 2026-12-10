import { describe, expect, it } from "vitest";

import { juntarModelos, lerModelos } from "./modelo-de-interesse";

describe("lerModelos", () => {
  it("o mesmo modelo sai sempre com o mesmo nome", () => {
    for (const texto of ["tem a titan 160?", "Quero uma CG Titan", "honda cg 160 titan", "TITAN"]) {
      expect(lerModelos(texto)).toEqual(["CG 160 Titan"]);
    }
    expect(lerModelos("Vocês têm a Yamaha Fazer 250?")).toEqual(["Fazer FZ25"]);
    expect(lerModelos("fz25 tem?")).toEqual(["Fazer FZ25"]);
    expect(lerModelos("cb 300f twister")).toEqual(["CB Twister"]);
    expect(lerModelos("tem Ténéré?")).toEqual(["Ténéré 250"]);
  });

  it("lê mais de um, na ordem em que o cliente falou", () => {
    expect(lerModelos("tô entre a Bros e a Biz")).toEqual(["Bros 160", "Biz"]);
  });

  it("'fazer' verbo não é moto", () => {
    expect(lerModelos("quero fazer uma simulação")).toEqual([]);
    expect(lerModelos("dá pra fazer em 48x?")).toEqual([]);
    expect(lerModelos("quero uma fazer")).toEqual(["Fazer"]);
  });

  it("a moto que a pessoa já tem não é interesse", () => {
    expect(lerModelos("tenho uma biz 2018")).toEqual([]);
    expect(lerModelos("tenho interesse na biz, quanto de entrada?")).toEqual(["Biz"]);
    expect(lerModelos("Quero a Bros. Dou minha biz de entrada")).toEqual(["Bros 160"]);
  });

  it("palavra parecida não vira modelo", () => {
    expect(lerModelos("popular, fantástico, recomeçar, 300 reais")).toEqual([]);
  });
});

describe("juntarModelos", () => {
  it("não repete, não apaga o que havia e para em três", () => {
    expect(juntarModelos("Biz", ["Biz", "Bros 160"])).toBe("Biz, Bros 160");
    expect(juntarModelos("biz", ["Biz"])).toBe("biz");
    expect(juntarModelos("A, B, C", ["Biz"])).toBe("A, B, C");
    expect(juntarModelos(undefined, ["Pop 110i"])).toBe("Pop 110i");
  });
});
