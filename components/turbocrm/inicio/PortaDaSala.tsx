"use client";

/**
 * O cartão grande do Início que convida a entrar na Sala de vendas (o funil, com
 * Inbox, Contatos e Catálogo). A ilustração do atendente na mesa sai por cima do
 * cartão de propósito: é a peça que chama o clique.
 */
import Image from "next/image";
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
    <Link
      href={primeira.href}
      {...intencao(primeira.href)}
      className="tcrm-porta tcrm-porta-sala"
      data-testid="porta-da-sala"
    >
      <span className="relative z-10 flex min-w-0 flex-col items-start">
        <span className="tcrm-sala-selo">
          <i aria-hidden />
          {t("Sua mesa está pronta")}
        </span>
        <span className="mt-3 block text-3xl leading-none font-extrabold tracking-tight sm:text-4xl">
          {t("Sala de vendas")}
        </span>
        <span className="mt-2 block max-w-68 text-sm text-white/85">
          {t("Seus clientes, suas conversas e o funil esperando por você.")}
        </span>
        <span className="tcrm-porta-entrar">
          {t("Entrar na sala")} <ArrowRight size={16} weight="bold" aria-hidden />
        </span>
      </span>
      {/* Decorativa: o texto ao lado já diz para onde o cartão leva. */}
      <Image
        priority
        src="/turbocrm/sala-de-vendas.webp"
        alt=""
        aria-hidden
        className="tcrm-sala-ilustra"
        width={640}
        height={765}
      />
    </Link>
  );
}
