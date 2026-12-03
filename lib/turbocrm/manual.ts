/**
 * O corpo de uma seção do manual de atendimento é texto simples, com quatro
 * marcas de começo de linha — o suficiente para quem escreve em SQL e sem
 * precisar de uma biblioteca de markdown:
 *
 *   ## subtítulo
 *   - item de lista
 *   > fala sugerida (o que o consultor pode mandar ao cliente)
 *   ! cuidado (o que não fazer)
 *
 * Linha em branco separa parágrafos. `**texto**` vira negrito.
 */
export type Bloco =
  | { tipo: "subtitulo"; texto: string }
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "lista"; itens: string[] }
  | { tipo: "fala"; texto: string }
  | { tipo: "cuidado"; texto: string };

export interface SecaoDoManual {
  slug: string;
  titulo: string;
  resumo: string | null;
  corpo: string;
  so_gestor: boolean;
}

export function blocosDoCorpo(corpo: string): Bloco[] {
  const blocos: Bloco[] = [];
  let paragrafo: string[] = [];
  const fecharParagrafo = () => {
    if (paragrafo.length) blocos.push({ tipo: "paragrafo", texto: paragrafo.join(" ") });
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
    const ultimo = blocos[blocos.length - 1];
    if (sinal === "-") {
      if (ultimo?.tipo === "lista") ultimo.itens.push(texto);
      else blocos.push({ tipo: "lista", itens: [texto] });
    } else if (sinal === ">" && ultimo?.tipo === "fala") {
      // Várias linhas `>` seguidas são uma fala só, em várias linhas.
      ultimo.texto += `\n${texto}`;
    } else {
      blocos.push({ tipo: sinal === "##" ? "subtitulo" : sinal === ">" ? "fala" : "cuidado", texto });
    }
  }
  fecharParagrafo();
  return blocos;
}

/** Partes de um texto com `**negrito**`: as de índice ímpar são negrito. */
export function partesComNegrito(texto: string): string[] {
  return texto.split("**");
}
