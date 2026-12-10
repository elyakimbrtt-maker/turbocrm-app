"use client";

/**
 * Cabeçalho de página do TurboCRM: título, contagem ao lado e uma frase curta.
 */
import type { ReactNode } from "react";

import { useT } from "@/hooks/i18n/useT";

export function CabecalhoDaPagina({
  titulo,
  descricao,
  contagem,
}: {
  titulo: string;
  descricao?: string;
  contagem?: ReactNode;
}) {
  const t = useT();
  return (
    <div className="tcrm-cabecalho-da-pagina pb-4">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <h1 className="text-xl leading-tight font-semibold">{t(titulo)}</h1>
          {contagem ? (
            <span className="text-sm text-text-muted tabular-nums">
              {contagem}
            </span>
          ) : null}
        </div>
        {descricao ? <p className="mt-1 text-sm text-text-muted">{t(descricao)}</p> : null}
      </div>
    </div>
  );
}
