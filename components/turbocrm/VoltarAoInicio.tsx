"use client";

/** A volta das telas que se abrem pelos cartões do Início e não estão no menu lateral. */
import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { ArrowLeft } from "@/lib/ui/icons";

export function VoltarAoInicio() {
  const t = useT();
  return (
    <Link
      href="/app/inicio"
      className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm text-text-muted hover:text-text sm:min-h-8"
    >
      <ArrowLeft size={16} aria-hidden /> {t("Início")}
    </Link>
  );
}
