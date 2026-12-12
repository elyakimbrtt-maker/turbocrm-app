"use client";

/**
 * Os cartões menores do Início: Workshop e Agenda. São a porta dessas telas —
 * o menu lateral não as repete. A Agenda segue a régua de quem pode vê-la.
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { useT } from "@/hooks/i18n/useT";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { useDestinosVisiveis } from "@/hooks/turbocrm/useTelasDaSala";
import { ArrowRight } from "@/lib/ui/icons";

/** O dia de hoje na loja e quantos compromissos a pessoa tem (null = não consegui ler). */
export interface HojeNaAgenda {
  dia: number;
  compromissos: number | null;
}

function Porta({
  href,
  titulo,
  texto,
  children,
}: {
  href: string;
  titulo: string;
  texto: string;
  children: ReactNode;
}) {
  const intencao = usePrefetchPorIntencao();
  return (
    <Link
      href={href}
      {...intencao(href)}
      className="tcrm-porta tcrm-porta-menor tcrm-porta-ilustrada"
    >
      <span className="relative z-10 min-w-0">
        <span className="flex items-center gap-2 text-xl leading-tight font-bold tracking-tight">
          {titulo} <ArrowRight size={16} weight="bold" aria-hidden />
        </span>
        <span className="mt-1.5 block max-w-44 text-sm text-text-muted">{texto}</span>
      </span>
      {children}
    </Link>
  );
}

export function PortasMenores({ hoje }: { hoje: HojeNaAgenda }) {
  const t = useT();
  const agenda = useDestinosVisiveis().has("/app/agenda");
  const n = hoje.compromissos;
  const textoDaAgenda =
    n === null
      ? t("Visitas e horários marcados.")
      : n === 0
        ? t("Você não tem nada marcado hoje.")
        : n === 1
          ? t("Você tem 1 compromisso hoje.")
          : `${t("Você tem")} ${n} ${t("compromissos hoje.")}`;
  return (
    <div className="flex flex-col gap-5">
      <Porta
        href="/app/workshop"
        titulo={t("Workshop")}
        texto={t("Cartas rápidas para vender melhor.")}
      >
        {/* O atendente da sala, estudando as cartas. */}
        <Image
          src="/turbocrm/workshop.webp"
          alt=""
          aria-hidden
          width={413}
          height={560}
          className="tcrm-porta-ilustra"
        />
      </Porta>
      {agenda && (
        <Porta href="/app/agenda" titulo={t("Agenda")} texto={textoDaAgenda}>
          {/* O atendente com o calendário; o dia de hoje vai escrito na folha. */}
          <span className="tcrm-porta-ilustra tcrm-agenda-ilustra" aria-hidden>
            <Image src="/turbocrm/agenda.webp" alt="" width={458} height={560} />
            <b>{hoje.dia}</b>
          </span>
        </Porta>
      )}
    </div>
  );
}
