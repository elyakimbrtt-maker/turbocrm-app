"use client";

/**
 * O Workshop do TurboCRM: baralhos de flashcards sobre como a loja vende.
 * A pessoa abre um baralho, vira a carta, e marca "Dominei" ou "Ainda não".
 * O progresso (XP, nível, baralhos completos) fica no navegador, por pessoa e
 * empresa — é um jogo de estudo, não um registro da loja.
 *
 * shortcut: progresso em localStorage, então não segue a pessoa para outro
 * aparelho nem aparece para o gestor; vira tabela quando o gestor quiser ver.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import {
  cartasDoCorpo,
  chaveDaCarta,
  iconeETitulo,
  nivel,
  partesComNegrito,
  type Bloco,
  type Carta,
  type SecaoDoManual,
} from "@/lib/turbocrm/manual";
import { ArrowLeft, ArrowRight, BookOpen, Check, Copy, Lock, Warning, X } from "@/lib/ui/icons";

const XP_POR_CARTA = 10;

interface Baralho {
  secao: SecaoDoManual;
  icone: string | null;
  nome: string;
  cartas: Carta[];
}

function useProgresso(chave: string) {
  const [dominadas, setDominadas] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(chave) ?? "[]") as unknown;
      if (Array.isArray(salvo)) setDominadas(new Set(salvo.filter((s): s is string => typeof s === "string")));
    } catch {
      // Progresso ilegível começa do zero; não é dado da loja.
    }
  }, [chave]);
  const marcar = useCallback(
    (id: string, sim: boolean) =>
      setDominadas((atual) => {
        if (atual.has(id) === sim) return atual;
        const novo = new Set(atual);
        if (sim) novo.add(id);
        else novo.delete(id);
        try {
          localStorage.setItem(chave, JSON.stringify([...novo]));
        } catch {
          // Sem espaço ou modo privado: o progresso vale só nesta aba.
        }
        return novo;
      }),
    [chave],
  );
  return { dominadas, marcar };
}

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
    <div className="relative rounded-2xl rounded-tl-sm border border-accent/25 bg-accent/10 py-2.5 pr-11 pl-3.5 text-left text-sm leading-relaxed whitespace-pre-line">
      <Texto texto={texto} />
      <button
        type="button"
        aria-label={t("Copiar fala")}
        onClick={(e) => {
          e.stopPropagation();
          void navigator.clipboard?.writeText(texto.replaceAll("**", "")).then(() => {
            setCopiada(true);
            setTimeout(() => setCopiada(false), 1500);
          });
        }}
        className="absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-accent/15 hover:text-text active:scale-95"
      >
        {copiada ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      </button>
    </div>
  );
}

function BlocoDoVerso({ bloco }: { bloco: Bloco }) {
  switch (bloco.tipo) {
    case "paragrafo":
      return (
        <p className="text-[0.95rem] leading-relaxed">
          <Texto texto={bloco.texto} />
        </p>
      );
    case "lista":
      return (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-left text-[0.95rem] leading-relaxed marker:text-accent">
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
        <div className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-left text-sm leading-relaxed">
          <Warning size={17} aria-hidden className="mt-0.5 shrink-0 text-amber-500" />
          <span>
            <Texto texto={bloco.texto} />
          </span>
        </div>
      );
  }
}

function MesaDoBaralho({
  baralho,
  dominadas,
  marcar,
  fechar,
}: {
  baralho: Baralho;
  dominadas: Set<string>;
  marcar: (id: string, sim: boolean) => void;
  fechar: () => void;
}) {
  const t = useT();
  const { cartas, secao } = baralho;
  const [indice, setIndice] = useState(0);
  const [virada, setVirada] = useState(false);
  // De que lado a carta nova entra: a mesma direção do gesto (consistência espacial).
  const [lado, setLado] = useState<"prox" | "ant" | null>(null);
  const fim = indice >= cartas.length;
  const carta = cartas[indice];
  const feitas = cartas.filter((c) => dominadas.has(chaveDaCarta(secao.slug, c))).length;

  const ir = useCallback(
    (i: number) => {
      const alvo = Math.max(0, Math.min(i, cartas.length));
      setLado(alvo > indice ? "prox" : alvo < indice ? "ant" : null);
      setVirada(false);
      setIndice(alvo);
    },
    [cartas.length, indice],
  );

  // A página de trás não rola com a mesa aberta (no celular ela "vaza" pelo toque).
  useEffect(() => {
    const antes = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = antes;
    };
  }, []);

  // Arrastar a carta para o lado troca de carta. Um peteleco rápido basta
  // (velocidade > 0,11 px/ms), sem exigir arrastar longe; no começo e no fim
  // do baralho o arrasto amortece. O transform vai direto no elemento.
  const arrasto = useRef<{ x0: number; t0: number; id: number; ativo: boolean } | null>(null);
  const ignorarClique = useRef(false);
  const cartaRef = useRef<HTMLDivElement>(null);
  const soltar = (e: PointerEvent) => {
    const a = arrasto.current;
    arrasto.current = null;
    const el = cartaRef.current;
    if (!a || a.id !== e.pointerId || !a.ativo || !el) return;
    const dx = e.clientX - a.x0;
    const rapido = Math.abs(dx) / Math.max(1, e.timeStamp - a.t0) > 0.11;
    el.style.transition = "transform 220ms cubic-bezier(0.23, 1, 0.32, 1)";
    el.style.transform = "";
    // O clique que o navegador manda depois do arrasto não vira a carta.
    if (e.type === "pointerup") ignorarClique.current = true;
    if (Math.abs(dx) > 90 || rapido) {
      if (dx < 0) ir(indice + 1);
      else if (indice > 0) ir(indice - 1);
    }
  };
  const responder = (sim: boolean) => {
    if (carta) marcar(chaveDaCarta(secao.slug, carta), sim);
    ir(indice + 1);
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
      else if (e.key === "ArrowRight") ir(indice + 1);
      else if (e.key === "ArrowLeft") ir(indice - 1);
      else if ((e.key === " " || e.key === "Enter") && !fim && (e.target as HTMLElement).tagName !== "BUTTON") {
        e.preventDefault();
        setVirada((v) => !v);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [fechar, fim, indice, ir]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={baralho.nome}
      className="tcrm-mesa fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={fechar}
    >
      <div className="tcrm-mesa-painel flex w-full max-w-md flex-col gap-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 text-white">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-2xl" aria-hidden>
              {baralho.icone ?? "📘"}
            </span>
            <span className="truncate font-semibold">{baralho.nome}</span>
          </div>
          <button
            type="button"
            aria-label={t("Fechar")}
            onClick={fechar}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 active:scale-95"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="flex gap-1" aria-hidden>
          {cartas.map((c, i) => (
            <span
              key={i}
              className="tcrm-segmento h-1.5 flex-1 rounded-full"
              data-estado={
                dominadas.has(chaveDaCarta(secao.slug, c)) ? "feita" : i === indice ? "atual" : "nada"
              }
            />
          ))}
        </div>

        {fim ? (
          <div className="tcrm-fim-do-baralho flex flex-col items-center gap-3 rounded-3xl border border-border bg-surface px-6 py-10 text-center">
            <span className="text-6xl" aria-hidden>
              {feitas === cartas.length ? "🏆" : "🎯"}
            </span>
            <h2 className="text-2xl font-bold tracking-[-0.02em]">
              {feitas === cartas.length ? t("Baralho completo!") : t("Fim do baralho")}
            </h2>
            <p className="text-text-muted">
              <span className="font-semibold text-text tabular-nums">
                {feitas}/{cartas.length}
              </span>{" "}
              {t("cartas dominadas")} ·{" "}
              <span className="font-semibold text-accent tabular-nums">+{feitas * XP_POR_CARTA} XP</span>
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => ir(0)}
                className="rounded-full border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent/10 active:scale-[0.97]"
              >
                {t("Revisar de novo")}
              </button>
              <button
                type="button"
                onClick={fechar}
                className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white transition-transform active:scale-[0.97]"
              >
                {t("Voltar aos baralhos")}
              </button>
            </div>
          </div>
        ) : carta ? (
          <>
            <div
              ref={cartaRef}
              className="tcrm-arrastavel"
              onPointerDown={(e) => {
                if (!e.isPrimary || arrasto.current) return;
                arrasto.current = { x0: e.clientX, t0: e.timeStamp, id: e.pointerId, ativo: false };
              }}
              onPointerMove={(e) => {
                const a = arrasto.current;
                const el = cartaRef.current;
                if (!a || a.id !== e.pointerId || !el) return;
                let dx = e.clientX - a.x0;
                if (!a.ativo) {
                  if (Math.abs(dx) < 8) return;
                  a.ativo = true;
                  el.setPointerCapture(e.pointerId);
                  el.style.transition = "none";
                }
                if (dx > 0 && indice === 0) dx *= 0.3;
                el.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
              }}
              onPointerUp={soltar}
              onPointerCancel={soltar}
            >
              <button
                key={indice}
                type="button"
                aria-label={t("Virar carta")}
                aria-pressed={virada}
                onClick={() => {
                  if (ignorarClique.current) {
                    ignorarClique.current = false;
                    return;
                  }
                  setVirada((v) => !v);
                }}
                data-lado={lado ?? undefined}
                className="tcrm-carta block w-full text-left"
              >
                <span className="tcrm-carta-interna grid" data-virada={virada}>
                  <span className="tcrm-face flex min-h-[min(22rem,58svh)] flex-col rounded-3xl border border-border bg-surface p-5 [grid-area:1/1] sm:p-6">
                    <span className="text-xs font-medium tracking-wide text-text-muted uppercase tabular-nums">
                      {indice + 1} / {cartas.length}
                    </span>
                    <span className="flex flex-1 items-center justify-center py-6 text-center text-xl leading-snug font-bold tracking-[-0.02em] text-balance sm:text-2xl">
                      {carta.frente}
                    </span>
                    <span className="text-center text-xs text-text-muted">{t("Toque para virar")}</span>
                  </span>
                  <span className="tcrm-face tcrm-verso flex min-h-[min(22rem,58svh)] flex-col gap-3 rounded-3xl border border-accent/40 bg-surface p-5 [grid-area:1/1] sm:p-6">
                    <span className="text-xs font-semibold tracking-wide text-accent uppercase">{carta.frente}</span>
                    <span className="flex max-h-[52svh] flex-col gap-3 overflow-y-auto overscroll-contain">
                      {carta.verso.map((b, j) => (
                        <BlocoDoVerso key={j} bloco={b} />
                      ))}
                    </span>
                  </span>
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={t("Anterior")}
                disabled={indice === 0}
                onClick={() => ir(indice - 1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95 disabled:opacity-30"
              >
                <ArrowLeft size={18} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => responder(false)}
                className="h-11 flex-1 rounded-full bg-white/10 text-sm font-medium text-white transition-colors hover:bg-white/20 active:scale-[0.97]"
              >
                {t("Ainda não")}
              </button>
              <button
                type="button"
                onClick={() => responder(true)}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-accent text-sm font-semibold text-white transition-transform active:scale-[0.97]"
              >
                <Check size={16} aria-hidden />
                {t("Dominei")}
              </button>
              <button
                type="button"
                aria-label={t("Próxima")}
                onClick={() => ir(indice + 1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95"
              >
                <ArrowRight size={18} aria-hidden />
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function Workshop({ secoes }: { secoes: SecaoDoManual[] }) {
  const t = useT();
  const { user, activeOrg } = useAuth();
  const { dominadas, marcar } = useProgresso(`turbocrm-workshop:${user.id}:${activeOrg?.orgId ?? ""}`);
  const [aberto, setAberto] = useState<string | null>(null);

  const baralhos = useMemo<Baralho[]>(
    () =>
      secoes
        .map((secao) => {
          const [icone, nome] = iconeETitulo(secao.titulo);
          return { secao, icone, nome, cartas: cartasDoCorpo(secao.corpo) };
        })
        .filter((b) => b.cartas.length > 0),
    [secoes],
  );

  if (baralhos.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
        <BookOpen size={32} aria-hidden className="text-text-muted" />
        <p className="text-sm text-text-muted">{t("O workshop ainda não foi preenchido.")}</p>
      </div>
    );
  }

  const feitasDe = (b: Baralho) => b.cartas.filter((c) => dominadas.has(chaveDaCarta(b.secao.slug, c))).length;
  const total = baralhos.reduce((n, b) => n + b.cartas.length, 0);
  const feitas = baralhos.reduce((n, b) => n + feitasDe(b), 0);
  const completos = baralhos.filter((b) => feitasDe(b) === b.cartas.length).length;
  const NOMES_DE_NIVEL: Record<string, string> = {
    Novato: t("Novato"),
    Aprendiz: t("Aprendiz"),
    Consultor: t("Consultor"),
    Pro: t("Pro"),
    Lenda: t("Lenda da Moto Line"),
  };
  const baralhoAberto = baralhos.find((b) => b.secao.slug === aberto);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="tcrm-placar flex flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl border border-border bg-surface p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-2xl" aria-hidden>
            🎮
          </span>
          <div>
            <p className="text-xs font-medium tracking-wide text-text-muted uppercase">{t("Seu nível")}</p>
            <p className="text-lg font-bold">{NOMES_DE_NIVEL[nivel(feitas, total)]}</p>
          </div>
        </div>
        <div className="min-w-[12rem] flex-1">
          <div className="mb-1.5 flex justify-between text-sm">
            <span className="text-text-muted">
              <span className="font-semibold text-text tabular-nums">
                {feitas}/{total}
              </span>{" "}
              {t("cartas dominadas")}
            </span>
            <span className="font-semibold text-accent tabular-nums">{feitas * XP_POR_CARTA} XP</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-accent/10">
            <div
              className="tcrm-barra-xp h-full rounded-full bg-accent"
              style={{ transform: `scaleX(${total ? feitas / total : 0})` }}
            />
          </div>
        </div>
        <p className="text-sm text-text-muted">
          🏆{" "}
          <span className="font-semibold text-text tabular-nums">
            {completos}/{baralhos.length}
          </span>{" "}
          {t("baralhos completos")}
        </p>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("Baralhos do workshop")}>
        {baralhos.map((b) => {
          const n = feitasDe(b);
          const completo = n === b.cartas.length;
          return (
            <li key={b.secao.slug}>
              <button
                type="button"
                onClick={() => setAberto(b.secao.slug)}
                className="tcrm-baralho group flex h-full w-full flex-col gap-3 rounded-3xl border border-border bg-surface p-5 text-left"
                data-completo={completo}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-4xl transition-transform group-hover:-rotate-6" aria-hidden>
                    {b.icone ?? "📘"}
                  </span>
                  {completo ? (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-500">
                      <Check size={12} aria-hidden />
                      {t("Completo")}
                    </span>
                  ) : b.secao.so_gestor ? (
                    <span className="flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs">
                      <Lock size={11} aria-hidden />
                      {t("Só gestores veem")}
                    </span>
                  ) : null}
                </span>
                <span>
                  <span className="block text-lg leading-tight font-bold tracking-[-0.01em]">{b.nome}</span>
                  {b.secao.resumo ? (
                    <span className="mt-1 line-clamp-2 block text-sm text-text-muted">{b.secao.resumo}</span>
                  ) : null}
                </span>
                <span className="mt-auto flex items-center gap-2 text-xs text-text-muted tabular-nums">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-accent/10">
                    <span
                      className="block h-full rounded-full bg-accent"
                      style={{ width: `${(n / b.cartas.length) * 100}%` }}
                    />
                  </span>
                  {n}/{b.cartas.length}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {baralhoAberto ? (
        <MesaDoBaralho
          key={baralhoAberto.secao.slug}
          baralho={baralhoAberto}
          dominadas={dominadas}
          marcar={marcar}
          fechar={() => setAberto(null)}
        />
      ) : null}
    </div>
  );
}
