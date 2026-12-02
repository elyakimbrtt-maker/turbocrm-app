"use client";

/**
 * TurboCRM — o post do robô de notícias como uma capa de jornal: uma manchete
 * grande por seção, as outras em cards com foto, e a dica de como usar o
 * assunto com o cliente. Cada card é um link para a matéria no portal.
 */
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import type { Noticia, SecaoDeNoticias } from "@/lib/turbocrm/noticias";
import { ArrowSquareOut, Lightbulb } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

/** Foto de capa; sem foto (ou se o portal recusar), um fundo na cor da marca com o emoji da seção. */
function Capa({ noticia, emoji, className }: { noticia: Noticia; emoji: string; className: string }) {
  const [falhou, setFalhou] = useState(false);
  const [carregada, setCarregada] = useState(false);
  if (!noticia.imagem || falhou) {
    return (
      <div className={cn("tcrm-capa-vazia flex items-center justify-center text-4xl", className)} aria-hidden>
        {emoji}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- foto de portal externo, sem otimização do next/image
    <img
      src={noticia.imagem}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      // Foto que veio do cache pode terminar antes da hidratação: sem esta conferência ela ficaria invisível.
      ref={(img) => {
        if (img?.complete && img.naturalWidth > 0) setCarregada(true);
      }}
      onLoad={() => setCarregada(true)}
      onError={() => setFalhou(true)}
      data-carregada={carregada}
      className={cn("tcrm-capa-foto object-cover", className)}
    />
  );
}

function Manchete({ noticia, emoji }: { noticia: Noticia; emoji: string }) {
  const t = useT();
  return (
    <a
      href={noticia.link}
      target="_blank"
      rel="noopener noreferrer"
      className="tcrm-noticia group relative block overflow-hidden rounded-2xl sm:col-span-3"
    >
      <Capa noticia={noticia} emoji={emoji} className="aspect-[16/9] w-full sm:aspect-[21/9]" />
      <div className="tcrm-veu-manchete absolute inset-0 flex flex-col justify-end p-4">
        {noticia.fonte && (
          <span className="mb-2 w-fit rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-black">
            {noticia.fonte}
          </span>
        )}
        <p className="line-clamp-3 max-w-[60ch] text-lg font-bold leading-snug tracking-[-0.02em] text-white sm:text-xl">
          {noticia.titulo}
        </p>
        <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-white/90">
          {t("Ler matéria")} <ArrowSquareOut size={14} aria-hidden />
        </span>
      </div>
    </a>
  );
}

function CardDeNoticia({ noticia, emoji }: { noticia: Noticia; emoji: string }) {
  const t = useT();
  return (
    <a
      href={noticia.link}
      target="_blank"
      rel="noopener noreferrer"
      className="tcrm-noticia tcrm-card-noticia group flex flex-col overflow-hidden rounded-2xl border"
    >
      <Capa noticia={noticia} emoji={emoji} className="aspect-[16/10] w-full" />
      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-3 text-sm font-semibold leading-snug">{noticia.titulo}</p>
        <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs text-text-muted">
          <span className="truncate font-medium">{noticia.fonte}</span>
          <span className="flex shrink-0 items-center gap-1 font-semibold text-accent">
            {t("Ler")} <ArrowSquareOut size={12} aria-hidden />
          </span>
        </span>
      </div>
    </a>
  );
}

export function NoticiasDoDia({ secoes, data }: { secoes: SecaoDeNoticias[]; data: string }) {
  const t = useT();
  return (
    <div className="mt-3 space-y-5">
      <div className="tcrm-faixa-jornal flex items-center gap-3 rounded-2xl px-4 py-3">
        <span className="text-2xl" aria-hidden>
          ☕
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold">{t("Suas manchetes de hoje")}</p>
          <p className="truncate text-xs text-text-muted">
            <span className="capitalize">{format(new Date(data), "EEEE, d 'de' MMMM", { locale: ptBR })}</span> ·{" "}
            {t("leia no café e chegue pronto para o dia")}
          </p>
        </div>
      </div>

      {secoes.map((s) => {
        const emoji = s.titulo.split(" ")[0] ?? "📰";
        // A seção se reconhece pelo emoji; a dica é literal para o dicionário achar a tradução.
        const dica = s.titulo.startsWith("💰")
          ? t("Na objeção da taxa: com a Selic alta, todo crédito do país fica caro — não é a loja. Mostre a notícia ao cliente.")
          : s.titulo.startsWith("🏍")
            ? t("Puxe assunto com o cliente: lançamento, preço novo e ranking de vendas abrem conversa.")
            : null;
        const [primeira, ...resto] = s.noticias;
        return (
          <section key={s.titulo}>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-text-muted">{s.titulo}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              {primeira && <Manchete noticia={primeira} emoji={emoji} />}
              {resto.map((n) => (
                <CardDeNoticia key={n.link} noticia={n} emoji={emoji} />
              ))}
            </div>
            {dica && (
              <p className="tcrm-dica-noticia mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-sm">
                <Lightbulb size={18} weight="fill" className="mt-0.5 shrink-0 text-accent" aria-hidden />
                <span>{dica}</span>
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
