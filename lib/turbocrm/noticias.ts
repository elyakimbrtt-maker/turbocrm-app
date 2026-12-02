/**
 * TurboCRM — o robô de notícias do feed da página Início.
 *
 * Todo dia às 8h (cron do host → `api/v1/cron/noticias-do-dia`) ele publica no
 * feed as manchetes do mercado de motos e da economia (juros, Selic,
 * financiamento), para o consultor ter argumento ao explicar a taxa do
 * financiamento. Fonte: o RSS de busca do Google Notícias (grátis, sem chave).
 * Só título, veículo e link: o texto fica no site de origem (direito autoral).
 * As buscas são fixas no código — nada de fora chega à URL.
 */

export interface Noticia {
  titulo: string;
  fonte: string | null;
  link: string;
}

/** O começo do texto marca o post do robô: a tela dá o nome, a rota evita repetir. */
export const MARCA_DO_ROBO = "📰 Notícias do dia";

const BUSCAS = [
  {
    titulo: "🏍️ Mercado de motos",
    q: '"mercado de motos" OR Abraciclo OR "vendas de motos" OR "emplacamento de motos" OR "motos mais vendidas" OR "lançamento de moto" -MotoGP when:7d',
  },
  {
    titulo: "💰 Juros e economia",
    q: '"taxa Selic" OR "Copom" Selic OR "juros do financiamento" OR "financiamento de veículos" OR "financiamento de motos" OR "juros altos" OR "inflação" IPCA when:3d',
  },
] as const;

const POR_SECAO = 4;

export function urlDaBusca(q: string): string {
  return (
    "https://news.google.com/rss/search?" +
    new URLSearchParams({ q, hl: "pt-BR", gl: "BR", ceid: "BR:pt-419" }).toString()
  );
}

function decodificar(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function campo(item: string, tag: string): string | null {
  const m = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m?.[1] ? decodificar(m[1]) : null;
}

export function lerNoticias(xml: string, max = POR_SECAO): Noticia[] {
  const vistos = new Set<string>();
  const saida: Noticia[] = [];
  for (const [, item = ""] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const link = campo(item, "link");
    const bruto = campo(item, "title");
    // Só https: o link vira href na tela.
    if (!link || !bruto || !link.startsWith("https://")) continue;
    const fonte = campo(item, "source");
    // O Google põe " - Veículo" no fim do título; o veículo já vai à parte.
    const titulo = fonte && bruto.endsWith(` - ${fonte}`) ? bruto.slice(0, -(fonte.length + 3)) : bruto;
    const chave = titulo.toLowerCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push({ titulo, fonte, link });
    if (saida.length >= max) break;
  }
  return saida;
}

/** O banco aceita até 5000 caracteres no post; os links do Google são longos. */
const TETO_DO_TEXTO = 5000;

export function textoDoPost(secoes: { titulo: string; noticias: Noticia[] }[]): string | null {
  for (let n = POR_SECAO; n >= 1; n--) {
    const com = secoes.filter((s) => s.noticias.length > 0);
    if (com.length === 0) return null;
    const blocos = com.map(
      (s) =>
        `${s.titulo}\n` +
        s.noticias
          .slice(0, n)
          .map((x) => `• ${x.titulo}${x.fonte ? ` (${x.fonte})` : ""}\n${x.link}`)
          .join("\n"),
    );
    const texto = `${MARCA_DO_ROBO}\n\n${blocos.join("\n\n")}`;
    if (texto.length <= TETO_DO_TEXTO) return texto;
  }
  return null;
}

/** Busca as seções; seção cujo Google falhar fica de fora (as outras seguem). */
export async function montarPostDoDia(): Promise<string | null> {
  const secoes = await Promise.all(
    BUSCAS.map(async (b) => {
      try {
        const res = await fetch(urlDaBusca(b.q), { signal: AbortSignal.timeout(10_000), cache: "no-store" });
        return { titulo: b.titulo, noticias: res.ok ? lerNoticias(await res.text()) : [] };
      } catch {
        return { titulo: b.titulo, noticias: [] };
      }
    }),
  );
  return textoDoPost(secoes);
}
