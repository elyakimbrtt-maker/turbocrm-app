import { describe, expect, it } from "vitest";

import { MARCA_DO_ROBO, lerNoticias, textoDoPost } from "./noticias";

const item = (titulo: string, link: string, fonte = "Estadão") =>
  `<item><title>${titulo} - ${fonte}</title><link>${link}</link><source url="https://x">${fonte}</source></item>`;

describe("lerNoticias", () => {
  it("separa o veículo do título e decodifica", () => {
    expect(lerNoticias(item("Honda &amp; Yamaha lideram", "https://news.google.com/a"))).toEqual([
      { titulo: "Honda & Yamaha lideram", fonte: "Estadão", link: "https://news.google.com/a" },
    ]);
  });

  it("descarta link que não é https e título repetido", () => {
    const xml = item("A", "javascript:alert(1)") + item("B", "https://n/1") + item("B", "https://n/2", "Terra");
    expect(lerNoticias(xml).map((n) => n.link)).toEqual(["https://n/1"]);
  });
});

describe("textoDoPost", () => {
  it("começa pela marca do robô e pula seção vazia", () => {
    const texto = textoDoPost([
      { titulo: "Motos", noticias: [{ titulo: "T", fonte: "G1", link: "https://n/1" }] },
      { titulo: "Juros", noticias: [] },
    ]);
    expect(texto).toBe(`${MARCA_DO_ROBO}\n\nMotos\n• T (G1)\nhttps://n/1`);
  });

  it("sem nenhuma notícia não publica", () => {
    expect(textoDoPost([{ titulo: "Motos", noticias: [] }])).toBeNull();
  });
});
