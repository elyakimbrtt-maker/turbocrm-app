import { lerEspecificacoes, textoDasEspecificacoes } from "@/lib/catalogo/especificacoes";
import { formatValorDoNegocio } from "@/lib/money";

/** Título, preço, ficha e descrição — a legenda da primeira foto no WhatsApp. */
export function textoDaMoto(p: {
  nome: string;
  marca: string | null;
  descricao: string | null;
  preco_cents: number | null;
  moeda: string | null;
  especificacoes?: unknown;
}): string {
  const titulo = [p.marca, p.nome].filter(Boolean).join(" ");
  const preco =
    p.preco_cents != null ? formatValorDoNegocio(p.preco_cents, p.moeda ?? "BRL", { semCentavos: true }) : null;
  return [
    [`*${titulo}*`, preco].filter(Boolean).join("\n"),
    textoDasEspecificacoes(lerEspecificacoes(p.especificacoes)),
    p.descricao?.trim(),
  ]
    .filter(Boolean)
    .join("\n\n");
}
