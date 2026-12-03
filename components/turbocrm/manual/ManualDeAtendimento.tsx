"use client";

/**
 * O manual de atendimento da loja: um índice à esquerda e as seções em cards.
 * O texto vem do banco (`turbocrm_manual_secoes`) em pt-BR; só a moldura passa
 * pelo dicionário. As falas sugeridas têm botão de copiar, para o consultor
 * colar direto no WhatsApp.
 */
import { useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { blocosDoCorpo, partesComNegrito, type Bloco, type SecaoDoManual } from "@/lib/turbocrm/manual";
import { BookOpen, Check, Copy, Lock, Warning } from "@/lib/ui/icons";

function Texto({ texto }: { texto: string }) {
  return (
    <>
      {partesComNegrito(texto).map((parte, i) =>
        i % 2 ? (
          <strong key={i} className="font-semibold text-text">
            {parte}
          </strong>
        ) : (
          parte
        ),
      )}
    </>
  );
}

function Fala({ texto }: { texto: string }) {
  const t = useT();
  const [copiada, setCopiada] = useState(false);
  return (
    <div className="relative rounded-2xl rounded-tl-sm border border-accent/25 bg-accent/10 py-3 pr-12 pl-4 text-sm leading-relaxed whitespace-pre-line">
      <Texto texto={texto} />
      <button
        type="button"
        aria-label={t("Copiar fala")}
        onClick={() => {
          void navigator.clipboard?.writeText(texto.replaceAll("**", "")).then(() => {
            setCopiada(true);
            setTimeout(() => setCopiada(false), 1500);
          });
        }}
        className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-accent/15 hover:text-text active:scale-95"
      >
        {copiada ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      </button>
    </div>
  );
}

function BlocoDoManual({ bloco }: { bloco: Bloco }) {
  switch (bloco.tipo) {
    case "subtitulo":
      return <h3 className="pt-2 text-base font-semibold tracking-tight">{bloco.texto}</h3>;
    case "paragrafo":
      return (
        <p className="text-sm leading-relaxed text-text-muted">
          <Texto texto={bloco.texto} />
        </p>
      );
    case "lista":
      return (
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-text-muted marker:text-accent">
          {bloco.itens.map((item, i) => (
            <li key={i}>
              <Texto texto={item} />
            </li>
          ))}
        </ul>
      );
    case "fala":
      return <Fala texto={bloco.texto} />;
    case "cuidado":
      return (
        <div className="flex gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-sm leading-relaxed">
          <Warning size={18} aria-hidden className="mt-0.5 shrink-0 text-amber-600" />
          <span>
            <Texto texto={bloco.texto} />
          </span>
        </div>
      );
  }
}

export function ManualDeAtendimento({ secoes }: { secoes: SecaoDoManual[] }) {
  const t = useT();
  if (secoes.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
        <BookOpen size={32} aria-hidden className="text-text-muted" />
        <p className="text-sm text-text-muted">{t("O manual ainda não foi preenchido.")}</p>
      </div>
    );
  }
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[15rem_1fr]">
      <nav aria-label={t("Seções do manual")} className="lg:sticky lg:top-4 lg:self-start">
        <ol className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible">
          {secoes.map((s, i) => (
            <li key={s.slug} className="shrink-0">
              <a
                href={`#${s.slug}`}
                className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm text-text-muted transition-colors hover:bg-accent/10 hover:text-text lg:rounded-lg lg:border-0"
              >
                <span className="w-5 text-xs tabular-nums opacity-60">{i + 1}</span>
                <span className="truncate">{s.titulo}</span>
                {s.so_gestor ? <Lock size={12} aria-hidden className="shrink-0 opacity-60" /> : null}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex min-w-0 flex-col gap-5">
        {secoes.map((s, i) => (
          <section
            key={s.slug}
            id={s.slug}
            className="scroll-mt-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
          >
            <div className="mb-1 flex items-center gap-2 text-xs font-medium tracking-wide text-text-muted uppercase">
              <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              {s.so_gestor ? (
                <span className="flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 normal-case">
                  <Lock size={11} aria-hidden />
                  {t("Só gestores veem")}
                </span>
              ) : null}
            </div>
            <h2 className="text-xl font-bold tracking-[-0.02em]">{s.titulo}</h2>
            {s.resumo ? <p className="mt-1 text-sm text-text-muted">{s.resumo}</p> : null}
            <div className="mt-4 flex flex-col gap-3">
              {blocosDoCorpo(s.corpo).map((b, j) => (
                <BlocoDoManual key={j} bloco={b} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
