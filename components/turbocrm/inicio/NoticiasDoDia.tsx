"use client";

/**
 * TurboCRM — o post do robô de notícias como um carrossel: uma notícia por
 * vez (foto em cima, manchete embaixo), passando sozinha a cada 10 s. O
 * botão flutuante "Ver notícia" abre a matéria da vez no portal.
 *
 * O trilho é rolagem horizontal com scroll-snap: arrastar no celular vem de
 * graça do navegador. Quem marca o tempo é a animação da barrinha — quando
 * ela termina, passa para a próxima; parar a animação (mouse em cima, foco
 * dentro, "menos movimento") é parar o carrossel.
 */
import { useRef, useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import type { Noticia, SecaoDeNoticias } from "@/lib/turbocrm/noticias";
import { ArrowSquareOut } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

interface Slide extends Noticia {
  secao: string;
}

/** Motos e juros alternados, para o carrossel não ficar quatro vezes no mesmo assunto. */
function intercalar(secoes: SecaoDeNoticias[]): Slide[] {
  const saida: Slide[] = [];
  const maior = Math.max(0, ...secoes.map((s) => s.noticias.length));
  for (let i = 0; i < maior; i++) {
    for (const s of secoes) {
      const n = s.noticias[i];
      if (n) saida.push({ ...n, secao: s.titulo });
    }
  }
  return saida;
}

/** Foto de capa; sem foto (ou se o portal recusar), um fundo na cor da marca com o emoji da seção. */
function Capa({ noticia, emoji }: { noticia: Noticia; emoji: string }) {
  const [falhou, setFalhou] = useState(false);
  const [carregada, setCarregada] = useState(false);
  const classe = "aspect-[16/9] w-full";
  if (!noticia.imagem || falhou) {
    return (
      <div className={cn("tcrm-capa-vazia flex items-center justify-center text-5xl", classe)} aria-hidden>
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
      className={cn("tcrm-capa-foto object-cover", classe)}
    />
  );
}

export function NoticiasDoDia({ secoes }: { secoes: SecaoDeNoticias[] }) {
  const t = useT();
  const slides = intercalar(secoes);
  const [indice, setIndice] = useState(0);
  const trilho = useRef<HTMLDivElement>(null);
  const atual = slides[indice] ?? slides[0];
  if (!atual) return null;

  const ir = (i: number) => {
    const el = trilho.current;
    if (!el) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: suave ? "smooth" : "auto" });
  };

  return (
    <div
      className="tcrm-carrossel relative mt-3 overflow-hidden rounded-2xl border"
      role="region"
      aria-roledescription="carrossel"
      aria-label={t("Notícias do dia")}
    >
      <div
        ref={trilho}
        className="tcrm-carrossel-trilho flex overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (i !== indice && slides[i]) setIndice(i);
        }}
      >
        {slides.map((s, i) => {
          const emoji = s.secao.split(" ")[0] ?? "📰";
          return (
            <div
              key={s.link}
              className="w-full shrink-0 snap-start"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} / ${slides.length}`}
              aria-hidden={i !== indice}
            >
              <a href={s.link} target="_blank" rel="noopener noreferrer" tabIndex={i === indice ? 0 : -1} className="block overflow-hidden">
                <Capa noticia={s} emoji={emoji} />
              </a>
              <div className="px-4 pb-4 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-text-muted">
                  {s.secao}
                  {s.fonte ? ` · ${s.fonte}` : ""}
                </p>
                <p className="mt-1 line-clamp-3 max-w-[60ch] text-lg font-bold leading-snug tracking-[-0.02em]">{s.titulo}</p>
                {s.secao.startsWith("💰") && (
                  <p className="mt-1.5 text-xs text-text-muted">
                    💡 {t("Na objeção da taxa: com a Selic alta, todo crédito do país fica caro — não é a loja.")}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <a
        href={atual.link}
        target="_blank"
        rel="noopener noreferrer"
        className="tcrm-ver-noticia absolute right-3 top-3 flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-white"
      >
        {t("Ver notícia")} <ArrowSquareOut size={14} aria-hidden />
      </a>

      {slides.length > 1 && (
        <>
          {/* O relógio do carrossel: quando a barra enche, passa para a próxima. */}
          <span
            key={indice}
            className="tcrm-barra-tempo absolute inset-x-0 top-0 h-[3px] bg-accent"
            onAnimationEnd={() => ir((indice + 1) % slides.length)}
            aria-hidden
          />
          <div className="flex justify-center gap-0.5 pb-3">
            {slides.map((s, i) => (
              <button
                key={s.link}
                type="button"
                onClick={() => ir(i)}
                aria-label={`${t("Notícia")} ${i + 1}`}
                aria-current={i === indice}
                className="tcrm-ponto-carrossel flex h-6 w-6 items-center justify-center"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
