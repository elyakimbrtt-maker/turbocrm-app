import { z } from "zod";

/**
 * A FICHA TÉCNICA DO PRODUTO — uma lista ordenada de `{ rotulo, valor }`.
 *
 * Lista, e não colunas: cada ramo descreve o produto com campos próprios, e a
 * ordem é a da mensagem que o cliente recebe. Placa não é sugerida de
 * propósito: o que entra aqui vai para o cliente e para a IA.
 */
export const especificacaoSchema = z.object({
  rotulo: z.string().trim().min(1).max(40),
  valor: z.string().trim().min(1).max(120),
});
export const especificacoesSchema = z.array(especificacaoSchema).max(20);
export type Especificacao = z.infer<typeof especificacaoSchema>;

/** Os campos que o formulário já mostra em branco. */
export const ESPECIFICACOES_SUGERIDAS = [
  "Ano",
  "Quilometragem",
  "Cor",
  "Cilindrada",
  "Partida",
  "Freios",
  "Combustível",
] as const;

/** O que veio do banco, tolerante a linha antiga ou gravada por fora. */
export function lerEspecificacoes(bruto: unknown): Especificacao[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.flatMap((item) => {
    const lido = especificacaoSchema.safeParse(item);
    return lido.success ? [lido.data] : [];
  });
}

/** Sugeridas primeiro (em branco quando faltam), depois as que a loja criou. */
export function comSugeridas(atuais: readonly Especificacao[]): Especificacao[] {
  const sugeridas: readonly string[] = ESPECIFICACOES_SUGERIDAS;
  return [
    ...sugeridas.map((rotulo) => atuais.find((e) => e.rotulo === rotulo) ?? { rotulo, valor: "" }),
    ...atuais.filter((e) => !sugeridas.includes(e.rotulo)),
  ];
}

/** Só o que foi preenchido — é o que vai ao servidor. */
export function semVazias(lista: readonly Especificacao[]): Especificacao[] {
  return lista
    .map((e) => ({ rotulo: e.rotulo.trim(), valor: e.valor.trim() }))
    .filter((e) => e.rotulo !== "" && e.valor !== "");
}

/** Uma linha por característica, como vai na mensagem do WhatsApp. */
export function textoDasEspecificacoes(lista: readonly Especificacao[]): string {
  return lista.map((e) => `${e.rotulo}: ${e.valor}`).join("\n");
}
