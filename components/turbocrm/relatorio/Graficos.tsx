"use client";

/**
 * Os gráficos do relatório. Uma regra de cor em todos: o vermelho da marca é o
 * mês escolhido e o cinza é o mês anterior.
 */
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useT } from "@/hooks/i18n/useT";
import { textoDaEspera } from "@/lib/turbocrm/espera";
import type { DiaDoRelatorio, Relatorio, RespostaDoRelatorio } from "@/lib/turbocrm/relatorio";
import { cn } from "@/lib/utils";

const ATUAL = "var(--color-accent)";
const ANTES = "var(--color-text-subtle)";
const EIXO = { fontSize: 12, fill: "var(--color-text-muted)" };

export function Quadro({
  titulo,
  lado,
  className,
  children,
}: {
  titulo: string;
  lado?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn("tcrm-cartao-inicio flex min-w-0 flex-col rounded-xl border p-5", className)}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold">{titulo}</h2>
        {lado}
      </div>
      {children}
    </section>
  );
}

export function Vazio({ texto }: { texto: string }) {
  return (
    <p className="flex flex-1 items-center justify-center py-8 text-center text-sm text-text-muted">
      {texto}
    </p>
  );
}

function Barra({ largura }: { largura: number }) {
  return (
    <div className="tcrm-trilho h-2 w-full overflow-hidden rounded-full" aria-hidden>
      <div
        className="tcrm-barra-progresso h-full rounded-full"
        style={{ width: `${largura}%`, backgroundColor: ATUAL }}
      />
    </div>
  );
}

function Balao({
  titulo,
  linhas,
}: {
  titulo: string;
  linhas: Array<{ cor: string; nome: string; valor: string }>;
}) {
  return (
    <div className="rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 text-text-muted">{titulo}</p>
      {linhas.map((l) => (
        <p key={l.nome} className="flex items-center gap-2">
          <i className="h-0.5 w-3 rounded-full" style={{ background: l.cor }} />
          <b className="tabular-nums">{l.valor}</b>
          <span className="text-text-muted">{l.nome}</span>
        </p>
      ))}
    </div>
  );
}

type Medida = "conversas" | "espera_seg" | "leads" | "vendas";
const MEDIDAS: Array<{ chave: Medida; nome: string }> = [
  { chave: "conversas", nome: "Conversas respondidas" },
  { chave: "espera_seg", nome: "Tempo de resposta" },
  { chave: "leads", nome: "Leads recebidos" },
  { chave: "vendas", nome: "Vendas" },
];

/** Dia a dia do mês ao lado do mês anterior, no mesmo dia. Uma medida por vez: um eixo só. */
export function DiaADia({
  dados,
  nomeAtual,
  nomeAntes,
}: {
  dados: RespostaDoRelatorio;
  nomeAtual: string;
  nomeAntes: string;
}) {
  const t = useT();
  const [medida, setMedida] = useState<Medida>("conversas");
  const tempo = medida === "espera_seg";
  const porDia = (dias: DiaDoRelatorio[]) =>
    new Map(dias.map((d) => [Number(d.dia.slice(8, 10)), d[medida]]));
  const atual = porDia(dados.atual.dias);
  const antes = porDia(dados.anterior.dias);
  // Dia sem resposta não tem tempo (a linha pula); nas contagens, dia sem registro é zero.
  const vazio = tempo ? null : 0;
  const linhas = Array.from({ length: dados.ate_o_dia }, (_, i) => ({
    dia: i + 1,
    atual: atual.get(i + 1) ?? vazio,
    antes: antes.get(i + 1) ?? vazio,
  }));
  const texto = (v: number | null) => (tempo ? textoDaEspera(v, t) : String(v ?? 0));
  const series = [
    { cor: ATUAL, nome: nomeAtual },
    { cor: ANTES, nome: nomeAntes },
  ];

  return (
    <Quadro
      titulo={t("Dia a dia")}
      className="lg:col-span-2"
      lado={
        <span className="flex items-center gap-4 text-xs text-text-muted">
          {series.map((s) => (
            <span key={s.nome} className="flex items-center gap-1.5">
              <i className="h-0.5 w-4 rounded-full" style={{ background: s.cor }} /> {s.nome}
            </span>
          ))}
        </span>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t("Dia a dia")}>
        {MEDIDAS.map((m) => (
          <button
            key={m.chave}
            type="button"
            aria-pressed={medida === m.chave}
            onClick={() => setMedida(m.chave)}
            className="tcrm-relatorio-opcao"
          >
            {t(m.nome)}
          </button>
        ))}
      </div>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={linhas} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-border)" />
            <XAxis dataKey="dia" tick={EIXO} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis
              tick={EIXO}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              width={tempo ? 76 : 36}
              tickFormatter={(v: number) => (tempo && v > 0 ? textoDaEspera(v, t) : String(v))}
            />
            <Tooltip
              cursor={{ stroke: "var(--color-border-strong)" }}
              content={({ active, payload }) => {
                const l = payload?.[0]?.payload as (typeof linhas)[number] | undefined;
                if (!active || !l) return null;
                return (
                  <Balao
                    titulo={`${t("Dia")} ${l.dia}`}
                    linhas={series.map((s, i) => ({
                      ...s,
                      valor: texto(i === 0 ? l.atual : l.antes),
                    }))}
                  />
                );
              }}
            />
            <Line
              dataKey="antes"
              stroke={ANTES}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              dataKey="atual"
              stroke={ATUAL}
              strokeWidth={2}
              dot={{ r: 3, fill: ATUAL, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="min-h-8 cursor-pointer text-text-muted hover:text-text">
          {t("Ver os números de cada dia")}
        </summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-right tabular-nums">
            <thead className="text-xs text-text-muted">
              <tr>
                <th className="py-1.5 text-left font-medium">{t("Dia")}</th>
                <th className="py-1.5 font-medium">{nomeAtual}</th>
                <th className="py-1.5 font-medium">{nomeAntes}</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.dia} className="border-t border-border">
                  <td className="py-1.5 text-left">{l.dia}</td>
                  <td>{texto(l.atual)}</td>
                  <td className="text-text-muted">{texto(l.antes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Quadro>
  );
}

/** Em quanto tempo o cliente foi respondido: parte do total, este mês e o anterior. */
export function Esperas({ atual, antes }: { atual: number[]; antes: number[] }) {
  const t = useT();
  const FAIXAS = [
    t("Até 5 min"),
    t("De 5 a 30 min"),
    t("De 30 min a 1 hora"),
    t("De 1 a 4 horas"),
    t("Mais de 4 horas"),
  ];
  const total = atual.reduce((a, b) => a + b, 0);
  const totalAntes = antes.reduce((a, b) => a + b, 0);
  const parte = (n = 0, de = 0) => (de ? Math.round((n / de) * 100) : 0);
  return (
    <Quadro titulo={t("Quanto o cliente espera")}>
      {total === 0 ? (
        <Vazio texto={t("Nada para mostrar neste mês ainda.")} />
      ) : (
        <ul className="flex flex-col gap-6">
          {FAIXAS.map((nome, i) => (
            <li key={nome}>
              <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                <span>{nome}</span>
                <span className="tabular-nums">
                  {totalAntes > 0 && (
                    <span className="mr-2 text-xs text-text-muted">
                      {t("antes")} {parte(antes[i], totalAntes)}%
                    </span>
                  )}
                  <b>{parte(atual[i], total)}%</b>
                </span>
              </p>
              <Barra largura={parte(atual[i], total)} />
            </li>
          ))}
        </ul>
      )}
    </Quadro>
  );
}

export function Funil({ etapas }: { etapas: Relatorio["etapas"] }) {
  const t = useT();
  const maior = Math.max(1, ...etapas.map((e) => e.n));
  return (
    <Quadro
      titulo={t("Clientes no funil")}
      lado={<span className="text-xs text-text-muted">{t("agora")}</span>}
    >
      {etapas.length === 0 ? (
        <Vazio texto={t("Nenhum cliente em aberto.")} />
      ) : (
        <ul className="flex flex-col gap-4">
          {etapas.map((e) => (
            <li key={e.nome}>
              <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">{e.nome}</span>
                <b className="tabular-nums">{e.n}</b>
              </p>
              <Barra largura={(e.n / maior) * 100} />
            </li>
          ))}
        </ul>
      )}
    </Quadro>
  );
}

export function Horarios({ horas }: { horas: Relatorio["horas"] }) {
  const t = useT();
  const porHora = new Map(horas.map((h) => [h.hora, h.mensagens]));
  const linhas = Array.from({ length: 24 }, (_, hora) => ({
    hora,
    mensagens: porHora.get(hora) ?? 0,
  }));
  return (
    <Quadro titulo={t("Horário em que os clientes escrevem")} className="lg:col-span-2">
      {horas.length === 0 ? (
        <Vazio texto={t("Nada para mostrar neste mês ainda.")} />
      ) : (
        <div className="relative min-h-64 flex-1">
          <div className="absolute inset-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={linhas}
                margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
                barCategoryGap={2}
              >
                <CartesianGrid vertical={false} stroke="var(--color-border)" />
                <XAxis
                  dataKey="hora"
                  tick={EIXO}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={12}
                  tickFormatter={(h: number) => `${h}h`}
                />
                <YAxis
                  tick={EIXO}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <Tooltip
                  cursor={{ fill: "color-mix(in srgb, var(--color-text) 6%, transparent)" }}
                  content={({ active, payload }) => {
                    const l = payload?.[0]?.payload as (typeof linhas)[number] | undefined;
                    if (!active || !l) return null;
                    return (
                      <Balao
                        titulo={`${l.hora}h – ${l.hora + 1}h`}
                        linhas={[{ cor: ATUAL, nome: t("mensagens"), valor: String(l.mensagens) }]}
                      />
                    );
                  }}
                />
                <Bar
                  dataKey="mensagens"
                  fill={ATUAL}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </Quadro>
  );
}

export function Credito({ aprovados, negados }: { aprovados: number; negados: number }) {
  const t = useT();
  const total = aprovados + negados;
  return (
    <Quadro titulo={t("Crédito no mês")}>
      {total === 0 ? (
        <Vazio texto={t("Nenhum crédito respondido neste mês.")} />
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-5">
          <p className="text-4xl leading-none font-bold tracking-tight tabular-nums">
            {Math.round((aprovados / total) * 100)}%{" "}
            <span className="text-sm font-normal tracking-normal text-text-muted">
              {t("Aprovados").toLowerCase()}
            </span>
          </p>
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {aprovados > 0 && <i className="bg-success" style={{ flex: aprovados }} />}
            {negados > 0 && <i className="bg-text-subtle" style={{ flex: negados }} />}
          </div>
          <p className="flex flex-wrap justify-between gap-2 text-sm">
            <span className="flex items-center gap-2">
              <i className="size-2.5 rounded-full bg-success" aria-hidden /> {t("Aprovados")}{" "}
              <b>{aprovados}</b>
            </span>
            <span className="flex items-center gap-2">
              <i className="size-2.5 rounded-full bg-text-subtle" aria-hidden /> {t("Negados")}{" "}
              <b>{negados}</b>
            </span>
          </p>
        </div>
      )}
    </Quadro>
  );
}
