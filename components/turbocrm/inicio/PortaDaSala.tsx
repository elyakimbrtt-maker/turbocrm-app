"use client";

/** O botão grande do Início que leva à Sala de vendas (o funil, com Inbox, Contatos e Catálogo). */
import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { useTelasDaSala } from "@/hooks/turbocrm/useTelasDaSala";
import { ArrowRight } from "@/lib/ui/icons";

export function PortaDaSala() {
  const t = useT();
  const intencao = usePrefetchPorIntencao();
  const primeira = useTelasDaSala()[0];
  if (!primeira) return null;
  return (
    <Link href={primeira.href} {...intencao(primeira.href)} className="tcrm-porta" data-testid="porta-da-sala">
      <span className="relative z-10 min-w-0">
        <span className="block text-2xl leading-tight font-bold tracking-tight sm:text-3xl">{t("Sala de vendas")}</span>
        <span className="mt-1.5 block max-w-68 text-sm">
          {t("Seu funil, suas conversas, seus clientes e as motos da loja.")}
        </span>
        <span className="tcrm-porta-entrar">
          {t("Entrar")} <ArrowRight size={16} weight="bold" aria-hidden />
        </span>
      </span>
      {/* O funil em miniatura: as colunas e os cards do quadro que o botão abre. */}
      <span className="tcrm-porta-quadro" aria-hidden>
        {[3, 2, 3, 1].map((cards, i) => (
          <span key={i}>
            {Array.from({ length: cards }, (_, j) => (
              <i key={j} />
            ))}
          </span>
        ))}
      </span>
    </Link>
  );
}
