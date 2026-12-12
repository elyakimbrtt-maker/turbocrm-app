"use client";

/**
 * Os botões da Sala de vendas: Funil, Inbox, Contatos e Catálogo, sempre no mesmo
 * lugar e na mesma ordem, no alto das quatro telas. No celular o Inbox não os
 * mostra (a conversa precisa da altura toda; a barra de baixo já leva às telas).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ComponentType } from "react";

import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { ContagemDeConversas } from "@/components/turbocrm/ContagemDeConversas";
import { useT } from "@/hooks/i18n/useT";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { useTelasDaSala } from "@/hooks/turbocrm/useTelasDaSala";
import { telaDaSalaAberta, type TelaDaSala } from "@/lib/turbocrm/sala-de-vendas";
import { Funnel, IdentificationCard, Inbox, Storefront } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

const ICONES: Record<
  TelaDaSala["href"],
  ComponentType<{ size?: number; weight?: "regular" | "fill"; "aria-hidden"?: boolean }>
> = {
  "/app/kanban": Funnel,
  "/app/inbox": Inbox,
  "/app/contacts": IdentificationCard,
  "/app/products": Storefront,
};

export function BotoesDaSala({ className }: { className?: string }) {
  const t = useT();
  const caminho = usePathname();
  const telas = useTelasDaSala();
  const intencao = usePrefetchPorIntencao();
  // Acende no clique, sem esperar a tela chegar (mesma régua do menu lateral).
  const [indo, setIndo] = useState<{ href: string; de: string } | null>(null);
  const aberta = indo?.de === caminho ? indo.href : telaDaSalaAberta(caminho);

  return (
    <nav aria-label={t("Sala de vendas")} className={cn("tcrm-sala", className)}>
      {telas.map((tela) => {
        const { href } = tela;
        const Icone = ICONES[href];
        const aqui = aberta === href;
        return (
          <Link
            key={href}
            href={href}
            {...intencao(href)}
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey) setIndo({ href, de: caminho });
            }}
            aria-current={aqui ? "page" : undefined}
            className="tcrm-sala-botao"
          >
            <span className="tcrm-sala-icone">
              <Icone size={20} weight={aqui ? "fill" : "regular"} aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-xs leading-tight font-semibold sm:truncate sm:text-sm">{t(tela.nome)}</span>
              <span className="hidden truncate text-xs text-text-muted lg:block">
                {href === "/app/inbox" ? <ContagemDeConversas /> : t(tela.dica ?? "")}
              </span>
            </span>
            {href === "/app/inbox" && <ContadorDaFila compacto={false} />}
          </Link>
        );
      })}
    </nav>
  );
}
