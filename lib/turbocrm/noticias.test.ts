import { describe, expect, it } from "vitest";

import { MARCA_DO_ROBO, escolher, lerFeed, lerPost, textoDoPost } from "./noticias";

const AGORA = Date.parse("2026-12-02T12:00:00Z");
const item = (titulo: string, link: string, extra = "", data = "Wed, 02 Dec 2026 10:00:00 +0000") =>
  `<item><title><![CDATA[${titulo}]]></title><link>${link}</link><pubDate>${data}</pubDate>${extra}</item>`;

describe("lerFeed", () => {
  it("acha a foto em cada formato de portal e ignora logo em SVG", () => {
    const xml =
      item("A", "https://p/a", `<media:content url="https://p/a.jpg" medium="image"/>`) +
      item("B", "https://p/b", `<imagem-destaque>https://p/b.jpg</imagem-destaque><description>&lt;img src=&quot;https://p/logo.svg&quot;&gt;</description>`) +
      item("C", "https://p/c", `<description><![CDATA[<img src="https://p/c.jpg" />texto]]></description>`) +
      item("D", "https://p/d", `<media:content url="http://p/d.jpg"/>`);
    expect(lerFeed(xml, { url: "", nome: "P" }, AGORA).map((n) => n.imagem)).toEqual([
      "https://p/a.jpg",
      "https://p/b.jpg",
      "https://p/c.jpg",
      null,
    ]);
  });

  it("aplica o filtro do assunto, tira corrida, velharia, link sem https e o utm", () => {
    const xml =
      item("Vendas de motos sobem", "https://p/1?utm_source=rss&utm_medium=feed") +
      item("Fiat lança SUV", "https://p/2") +
      item("Motos na MotoGP", "https://p/3") +
      item("Motos antigas", "https://p/4", "", "Mon, 01 Jan 2024 10:00:00 +0000") +
      item("Motos golpe", "javascript:alert(1)");
    const lidas = lerFeed(xml, { url: "", nome: "g1", filtro: /motos?/i, fora: /motogp/i }, AGORA);
    expect(lidas.map((n) => n.link)).toEqual(["https://p/1"]);
  });
});

describe("escolher", () => {
  const n = (titulo: string, fonte: string, data: number) => ({ titulo, fonte, link: `https://p/${titulo}`, imagem: null, data });

  it("mais recentes primeiro, duas por portal, e completa com o que sobrou", () => {
    const itens = [n("a", "g1", 5), n("b", "g1", 4), n("c", "g1", 3), n("d", "Motoo", 1), n("A", "Motoo", 0)];
    expect(escolher(itens).map((x) => x.titulo)).toEqual(["a", "b", "d", "c"]);
  });
});

describe("textoDoPost e lerPost", () => {
  const secoes = [
    {
      titulo: "🏍️ Mercado de motos",
      noticias: [
        { titulo: "Honda (nova) lança", fonte: "Motoo", link: "https://p/1", imagem: "https://p/1.jpg" },
        { titulo: "Sem foto", fonte: null, link: "https://p/2", imagem: null },
      ],
    },
    { titulo: "💰 Juros e economia", noticias: [] },
  ];

  it("o texto começa pela marca, pula seção vazia e volta igual para a tela", () => {
    const texto = textoDoPost(secoes);
    expect(texto?.startsWith(MARCA_DO_ROBO)).toBe(true);
    expect(lerPost(texto ?? "")).toEqual([secoes[0]]);
  });

  it("lê o post antigo, sem foto", () => {
    const antigo = `${MARCA_DO_ROBO}\n\n💰 Juros e economia\n• Focus - Relatório (Banco Central)\nhttps://news.google.com/x`;
    expect(lerPost(antigo)).toEqual([
      {
        titulo: "💰 Juros e economia",
        noticias: [{ titulo: "Focus - Relatório", fonte: "Banco Central", link: "https://news.google.com/x", imagem: null }],
      },
    ]);
  });

  it("sem notícia não publica, e texto de pessoa não vira card", () => {
    expect(textoDoPost([{ titulo: "Motos", noticias: [] }])).toBeNull();
    expect(lerPost("Bom dia, equipe!")).toBeNull();
  });
});
