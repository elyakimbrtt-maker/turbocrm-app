/**
 * A Sala de vendas do TurboCRM: o funil, as conversas, os clientes e o catálogo
 * num lugar só. Esta lista é a fonte única dos botões da sala, do botão do Início
 * e do item do menu lateral (que por isso não repete estas telas).
 */
export interface TelaDaSala {
  href: "/app/kanban" | "/app/inbox" | "/app/contacts" | "/app/products";
  nome: string;
  dica?: string;
}

export const TELAS_DA_SALA: readonly TelaDaSala[] = [
  { href: "/app/kanban", nome: "Funil de vendas", dica: "Clientes por etapa" },
  { href: "/app/inbox", nome: "Inbox" },
  { href: "/app/contacts", nome: "Contatos", dica: "Todos os clientes" },
  { href: "/app/products", nome: "Catálogo", dica: "Motos e fichas" },
];

/** O funil abre em `/app/pipelines/<id>`; para a sala é a mesma tela. */
export function telaDaSalaAberta(pathname: string): TelaDaSala["href"] | null {
  if (pathname.startsWith("/app/pipelines/")) return "/app/kanban";
  return TELAS_DA_SALA.find((x) => pathname === x.href || pathname.startsWith(`${x.href}/`))?.href ?? null;
}
