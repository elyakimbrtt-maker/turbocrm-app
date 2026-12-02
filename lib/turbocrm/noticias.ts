/**
 * TurboCRM — o robô de notícias do feed da página Início.
 *
 * Todo dia às 8h (cron do host → `api/v1/cron/noticias-do-dia`) ele publica no
 * feed as manchetes do mercado de motos e da economia (juros, Selic,
 * financiamento), para o consultor começar o dia informado e com argumento
 * para a objeção da taxa. Fonte: o RSS público dos próprios portais (grátis,
 * sem chave), que traz o link direto da matéria e a foto de capa. Só título,
 * veículo, foto de capa e link — o texto fica no site de origem.
 * As fontes são fixas no código — nada de fora chega à URL.
 *
 * O post guarda tudo em texto (o feed não tem coluna para isso):
 *   📰 Notícias do dia
 *
 *   🏍️ Mercado de motos
 *   • Título (Veículo)
 *   https://link-da-materia
 *   🖼 https://foto-de-capa
 * `lerPost` desfaz esse formato para a tela montar os cards.
 */

export interface Noticia {
  titulo: string;
  fonte: string | null;
  link: string;
  imagem: string | null;
}

export interface SecaoDeNoticias {
  titulo: string;
  noticias: Noticia[];
}

/** O começo do texto marca o post do robô: a tela dá o nome, a rota evita repetir. */
export const MARCA_DO_ROBO = "📰 Notícias do dia";
const MARCA_DA_IMAGEM = "🖼 ";

interface Fonte {
  url: string;
  nome: string;
  /** Portal de assunto geral: só entra a matéria cujo título casa com o filtro. */
  filtro?: RegExp;
  /** O que não ajuda o vendedor, mesmo vindo de portal do assunto (corrida, por exemplo). */
  fora?: RegExp;
}

const CORRIDA = /motogp|moto1000gp|superbike|mundial de|campeonato|corrida|piloto|etapa|grid de largada|p[oó]dio/i;
const SOBRE_MOTO = /\bmotos?\b|motocicleta|scooter|motoboy|abraciclo|duas rodas/i;
const SOBRE_JUROS = /selic|copom|juros|infla[cç][aã]o|ipca|financiamento|cr[eé]dito|d[oó]lar|boletim focus|banco central/i;

const SECOES = [
  {
    titulo: "🏍️ Mercado de motos",
    diasNoMaximo: 4,
    fontes: [
      { url: "https://www.motoo.com.br/feed/", nome: "Motoo", fora: CORRIDA },
      { url: "https://motociclismoonline.com.br/feed/", nome: "Motociclismo", fora: CORRIDA },
      { url: "https://g1.globo.com/rss/g1/carros/", nome: "g1", filtro: SOBRE_MOTO, fora: CORRIDA },
    ],
  },
  {
    titulo: "💰 Juros e economia",
    diasNoMaximo: 3,
    fontes: [
      { url: "https://g1.globo.com/rss/g1/economia/", nome: "g1", filtro: SOBRE_JUROS },
      { url: "https://www.infomoney.com.br/feed/", nome: "InfoMoney", filtro: SOBRE_JUROS },
      { url: "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml", nome: "Agência Brasil", filtro: SOBRE_JUROS },
    ],
  },
] as const satisfies readonly { titulo: string; diasNoMaximo: number; fontes: readonly Fonte[] }[];

const POR_SECAO = 4;
const POR_FONTE = 2;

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

/** Só https vira link ou foto na tela (http seria conteúdo misto, e outro esquema seria perigoso). */
function https(url: string | null | undefined): string | null {
  const u = url?.trim();
  return u && u.startsWith("https://") && !/\s/.test(u) ? u : null;
}

/** A foto de capa no formato que cada portal usa; logo em SVG não conta. */
function imagemDoItem(item: string): string | null {
  const candidatos = [
    item.match(/<media:content[^>]*url="([^"]+)"/)?.[1],
    item.match(/<media:thumbnail[^>]*url="([^"]+)"/)?.[1],
    campo(item, "imagem-destaque"),
    item.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image/)?.[1],
    ...[...decodificar(item).matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]),
  ];
  for (const c of candidatos) {
    const url = https(c ? decodificar(c) : null);
    if (url && !/\.svg(\?|$)/i.test(url)) return url;
  }
  return null;
}

interface ItemDoFeed extends Noticia {
  data: number;
}

export function lerFeed(xml: string, fonte: Fonte, agora = Date.now(), diasNoMaximo = 3): ItemDoFeed[] {
  const saida: ItemDoFeed[] = [];
  for (const [, item = ""] of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const titulo = campo(item, "title")?.replace(/\s+/g, " ");
    // O utm_* que alguns portais põem no link não serve ao consultor.
    const link = https(campo(item, "link")?.replace(/\?utm_[^#]*$/, ""));
    if (!titulo || !link) continue;
    if ((fonte.filtro && !fonte.filtro.test(titulo)) || fonte.fora?.test(titulo)) continue;
    const data = Date.parse(campo(item, "pubDate") ?? "");
    if (Number.isFinite(data) && agora - data > diasNoMaximo * 86_400_000) continue;
    saida.push({ titulo, fonte: fonte.nome, link, imagem: imagemDoItem(item), data: Number.isFinite(data) ? data : 0 });
  }
  return saida;
}

/**
 * Mais recentes primeiro, sem título repetido e, na primeira passada, no
 * máximo duas por portal (variedade); se faltar, a segunda completa.
 */
export function escolher(itens: ItemDoFeed[], max = POR_SECAO): Noticia[] {
  const ordem = [...itens].sort((a, b) => b.data - a.data);
  const vistos = new Set<string>();
  const porFonte = new Map<string, number>();
  const saida: Noticia[] = [];
  for (const teto of [POR_FONTE, Infinity]) {
    for (const { data: _data, ...n } of ordem) {
      if (saida.length >= max) return saida;
      const chave = n.titulo.toLowerCase();
      const daFonte = porFonte.get(n.fonte ?? "") ?? 0;
      if (vistos.has(chave) || daFonte >= teto) continue;
      vistos.add(chave);
      porFonte.set(n.fonte ?? "", daFonte + 1);
      saida.push(n);
    }
  }
  return saida;
}

/** O banco aceita até 5000 caracteres no post. */
const TETO_DO_TEXTO = 5000;

export function textoDoPost(secoes: SecaoDeNoticias[]): string | null {
  const com = secoes.filter((s) => s.noticias.length > 0);
  if (com.length === 0) return null;
  for (let n = POR_SECAO; n >= 1; n--) {
    for (const comImagem of [true, false]) {
      const blocos = com.map(
        (s) =>
          `${s.titulo}\n` +
          s.noticias
            .slice(0, n)
            .map(
              (x) =>
                `• ${x.titulo}${x.fonte ? ` (${x.fonte})` : ""}\n${x.link}` +
                (comImagem && x.imagem ? `\n${MARCA_DA_IMAGEM}${x.imagem}` : ""),
            )
            .join("\n"),
      );
      const texto = `${MARCA_DO_ROBO}\n\n${blocos.join("\n\n")}`;
      if (texto.length <= TETO_DO_TEXTO) return texto;
    }
  }
  return null;
}

/**
 * O inverso de `textoDoPost`, para a tela. Lê também os posts antigos, sem
 * foto. Devolve null quando o texto não é do robô.
 */
export function lerPost(body: string): SecaoDeNoticias[] | null {
  if (!body.startsWith(MARCA_DO_ROBO)) return null;
  const secoes: SecaoDeNoticias[] = [];
  for (const linha of body.slice(MARCA_DO_ROBO.length).split("\n").map((l) => l.trim())) {
    if (!linha) continue;
    const atual = secoes.at(-1);
    const ultima = atual?.noticias.at(-1);
    if (linha.startsWith("• ")) {
      const m = linha.slice(2).match(/^(.*?)(?: \(([^()]+)\))?$/);
      atual?.noticias.push({ titulo: m?.[1] ?? linha.slice(2), fonte: m?.[2] ?? null, link: "", imagem: null });
    } else if (linha.startsWith(MARCA_DA_IMAGEM)) {
      if (ultima) ultima.imagem = https(linha.slice(MARCA_DA_IMAGEM.length));
    } else if (linha.startsWith("https://") && ultima && !ultima.link) {
      ultima.link = https(linha) ?? "";
    } else {
      secoes.push({ titulo: linha, noticias: [] });
    }
  }
  for (const s of secoes) s.noticias = s.noticias.filter((n) => n.link);
  return secoes.filter((s) => s.noticias.length > 0);
}

const NAVEGADOR = { "user-agent": "Mozilla/5.0 (compatible; TurboCRM-noticias/1.0)" };

/** O RSS pode vir em latin-1 (a Motoo vem); o charset está na declaração do XML. */
async function baixarTexto(url: string, ms: number): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(ms), cache: "no-store", headers: NAVEGADOR });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    const inicio = new TextDecoder("latin1").decode(bytes.slice(0, 300));
    const charset =
      inicio.match(/encoding="([^"]+)"/i)?.[1] ?? res.headers.get("content-type")?.match(/charset=([^;]+)/i)?.[1] ?? "utf-8";
    try {
      return new TextDecoder(charset.trim().toLowerCase()).decode(bytes);
    } catch {
      return new TextDecoder("utf-8").decode(bytes);
    }
  } catch {
    return null;
  }
}

/** Matéria sem foto no RSS: a capa que o próprio portal declara para redes sociais (og:image). */
async function capaDaPagina(link: string): Promise<string | null> {
  const html = await baixarTexto(link, 6_000);
  const meta =
    html?.match(/<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
    html?.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1];
  return https(meta ? decodificar(meta) : null);
}

/** Busca as seções; portal que falhar fica de fora (os outros seguem). */
export async function montarPostDoDia(): Promise<string | null> {
  const agora = Date.now();
  const secoes = await Promise.all(
    SECOES.map(async (s) => {
      const listas = await Promise.all(
        s.fontes.map(async (f: Fonte) => {
          const xml = await baixarTexto(f.url, 10_000);
          return xml ? lerFeed(xml, f, agora, s.diasNoMaximo) : [];
        }),
      );
      const noticias = escolher(listas.flat());
      await Promise.all(
        noticias.map(async (n) => {
          if (!n.imagem) n.imagem = await capaDaPagina(n.link);
        }),
      );
      return { titulo: s.titulo, noticias };
    }),
  );
  return textoDoPost(secoes);
}
