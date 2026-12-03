/**
 * O Workshop do TurboCRM: baralhos de cartas curtas, guardados em
 * `turbocrm_manual_secoes` (uma linha por baralho). O corpo do baralho é texto
 * simples, para quem escreve em SQL:
 *
 *   ## Frente da carta (a pergunta)
 *   verso: parágrafo curto
 *   - item de lista
 *   > fala sugerida (o que o consultor pode mandar ao cliente)
 *   ! cuidado (o que não fazer)
 *
 * Cada `##` abre uma carta nova. Linha em branco separa parágrafos.
 * `**texto**` vira negrito. O título do baralho pode começar com um emoji,
 * que vira o ícone dele.
 */
export type Bloco =
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "lista"; itens: string[] }
  | { tipo: "fala"; texto: string }
  | { tipo: "cuidado"; texto: string };

export interface Carta {
  frente: string;
  verso: Bloco[];
}

export interface SecaoDoManual {
  slug: string;
  titulo: string;
  resumo: string | null;
  corpo: string;
  so_gestor: boolean;
}

/** As cartas de um baralho. Texto antes do primeiro `##` é ignorado. */
export function cartasDoCorpo(corpo: string): Carta[] {
  const cartas: Carta[] = [];
  let paragrafo: string[] = [];
  const atual = () => cartas[cartas.length - 1];
  const fecharParagrafo = () => {
    if (paragrafo.length) atual()?.verso.push({ tipo: "paragrafo", texto: paragrafo.join(" ") });
    paragrafo = [];
  };
  for (const cru of corpo.replace(/\r\n?/g, "\n").split("\n")) {
    const linha = cru.trim();
    if (!linha) {
      fecharParagrafo();
      continue;
    }
    const marca = /^(##|-|>|!)\s+(.*)$/.exec(linha);
    if (!marca) {
      paragrafo.push(linha);
      continue;
    }
    fecharParagrafo();
    const sinal = marca[1] ?? "";
    const texto = marca[2] ?? "";
    if (sinal === "##") {
      cartas.push({ frente: texto, verso: [] });
      continue;
    }
    const carta = atual();
    if (!carta) continue;
    const ultimo = carta.verso[carta.verso.length - 1];
    if (sinal === "-") {
      if (ultimo?.tipo === "lista") ultimo.itens.push(texto);
      else carta.verso.push({ tipo: "lista", itens: [texto] });
    } else if (sinal === ">" && ultimo?.tipo === "fala") {
      // Várias linhas `>` seguidas são uma fala só, em várias linhas.
      ultimo.texto += `\n${texto}`;
    } else {
      carta.verso.push({ tipo: sinal === ">" ? "fala" : "cuidado", texto });
    }
  }
  fecharParagrafo();
  return cartas;
}

/** Separa o emoji do começo do título: "🏆 Quem vende mais" → ["🏆", "Quem vende mais"]. */
export function iconeETitulo(titulo: string): [string | null, string] {
  const m = /^(\p{Extended_Pictographic}[\p{Extended_Pictographic}️‍]*)\s+(.+)$/u.exec(titulo.trim());
  return m ? [m[1] ?? null, m[2] ?? titulo] : [null, titulo];
}

/** Partes de um texto com `**negrito**`: as de índice ímpar são negrito. */
export function partesComNegrito(texto: string): string[] {
  return texto.split("**");
}

/** A chave de uma carta no progresso: muda se a frente mudar, e aí ela volta a contar como nova. */
export function chaveDaCarta(slug: string, carta: Carta): string {
  return `${slug}#${carta.frente}`;
}

export const NIVEIS = [
  { ate: 0.25, nome: "Novato" },
  { ate: 0.5, nome: "Aprendiz" },
  { ate: 0.75, nome: "Consultor" },
  { ate: 1, nome: "Pro" },
] as const;

/** O nível pela fração de cartas dominadas; tudo dominado é "Lenda". */
export function nivel(dominadas: number, total: number): string {
  if (total > 0 && dominadas >= total) return "Lenda";
  const f = total > 0 ? dominadas / total : 0;
  return NIVEIS.find((n) => f < n.ate)?.nome ?? "Pro";
}
