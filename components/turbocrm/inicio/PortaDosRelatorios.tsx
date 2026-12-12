"use client";

/**
 * O cartão Relatórios do Início: a prévia. Leads de hoje, quem espera resposta
 * agora e, no mês, crédito e vendas. Consultor vê os seus números; gestor vê a
 * soma e uma linha por consultor, nas mesmas colunas. Tocar abre o relatório.
 */
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, useEffect, useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { usePreviaDoRelatorio } from "@/hooks/turbocrm/useRelatorio";
import { useDestinosVisiveis } from "@/hooks/turbocrm/useTelasDaSala";
import type { NumerosDaPrevia } from "@/lib/turbocrm/relatorio";
import { ArrowRight } from "@/lib/ui/icons";

/** O número sobe de 0 até o valor; sem animação para quem pediu menos movimento. */
function Contagem({ valor }: { valor: number }) {
  const [mostrado, setMostrado] = useState(0);
  useEffect(() => {
    const duracao = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900;
    const inicio = performance.now();
    let quadro = 0;
    const passo = (agora: number) => {
      const p = duracao ? Math.min(1, (agora - inicio) / duracao) : 1;
      setMostrado(Math.round(valor * (1 - (1 - p) ** 3)));
      if (p < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor]);
  return <>{mostrado}</>;
}

export function PortaDosRelatorios() {
  const t = useT();
  // Rótulos como t() literal, para o espanhol cobrir a tela.
  const COLUNAS: Array<{ chave: keyof NumerosDaPrevia; nome: string; quando: string }> = [
    { chave: "leads_hoje", nome: t("Leads"), quando: t("hoje") },
    { chave: "aguardando", nome: t("Esperando"), quando: t("agora") },
    { chave: "aprovados", nome: t("Aprovados"), quando: t("no mês") },
    { chave: "negados", nome: t("Negados"), quando: t("no mês") },
    { chave: "vendas", nome: t("Vendas"), quando: t("no mês") },
  ];
  const intencao = usePrefetchPorIntencao();
  const visivel = useDestinosVisiveis().has("/app/analise");
  const { data, isError } = usePreviaDoRelatorio(visivel);
  if (!visivel) return null;
  const maior = data ? Math.max(...COLUNAS.map(({ chave }) => data.total[chave])) : 0;

  return (
    <section className="tcrm-porta tcrm-porta-menor tcrm-porta-ilustrada tcrm-previa lg:col-start-1">
      <div className="tcrm-previa-topo">
        <Link href="/app/analise" {...intencao("/app/analise")} className="tcrm-previa-titulo">
          {t("Relatórios")} <ArrowRight size={16} weight="bold" aria-hidden />
        </Link>
        <span className="mt-1 block text-sm text-text-muted">
          {t("Como a loja está indo, em números.")}
        </span>
        {/* O atendente da sala, mostrando o gráfico subindo. */}
        <Image
          src="/turbocrm/relatorios.webp"
          alt=""
          aria-hidden
          width={388}
          height={560}
          className="tcrm-porta-ilustra"
        />
      </div>

      {isError ? null : (
        <>
          <dl className="tcrm-previa-linha">
            {COLUNAS.map(({ chave, nome, quando }) => (
              <div key={chave} className="flex min-w-0 flex-col-reverse">
                <dt className="mt-1.5 text-xs leading-tight text-text-muted">
                  <span className="block font-medium text-text">{nome}</span>
                  {quando}
                </dt>
                <dd className="text-2xl leading-none font-bold tracking-tight tabular-nums sm:text-3xl">
                  {data ? (
                    <Contagem valor={data.total[chave]} />
                  ) : (
                    <span className="text-text-subtle">–</span>
                  )}
                  {/* Barrinha: o tamanho deste número perto do maior dos cinco. */}
                  <i
                    className="tcrm-previa-barra"
                    style={
                      { "--p": data && maior ? data.total[chave] / maior : 0 } as CSSProperties
                    }
                  />
                </dd>
              </div>
            ))}
          </dl>

          {data && data.equipe.length > 0 && (
            <ul className="tcrm-previa-equipe">
              {data.equipe.map((c) => (
                <li key={c.user_id}>
                  <Link href={`/app/analise?consultor=${c.user_id}`} className="tcrm-previa-pessoa">
                    <span className="truncate text-sm font-medium">{c.nome}</span>
                    <span className="tcrm-previa-linha text-sm tabular-nums">
                      {COLUNAS.map(({ chave, nome, quando }) => (
                        <span key={chave} className={c[chave] ? undefined : "text-text-subtle"}>
                          <span className="sr-only">
                            {nome} {quando}:{" "}
                          </span>
                          {c[chave]}
                        </span>
                      ))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
