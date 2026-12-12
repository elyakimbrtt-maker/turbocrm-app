"use client";

/**
 * A tela Relatórios: o mês da pessoa (ou da equipe) ao lado do mês anterior até
 * o mesmo dia. Consultor abre direto nos próprios números; gestor começa pela
 * equipe, escolhe um consultor no alto ou na tabela e vê a mesma tela.
 */
import { useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { useRelatorio } from "@/hooks/turbocrm/useRelatorio";
import { formatValorDoNegocio } from "@/lib/money";
import { mudanca, textoDaEspera } from "@/lib/turbocrm/espera";
import type { ConsultorDoRelatorio } from "@/lib/turbocrm/relatorio";
import { CaretLeft, CaretRight } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { Credito, DiaADia, Esperas, Funil, Horarios, Quadro } from "./Graficos";

const EQUIPE = "equipe";
const dinheiro = (c: number) => formatValorDoNegocio(c, "BRL", { semCentavos: true });

function somarMes(mes: string, n: number): string {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

function Numero({
  nome,
  valor,
  antes,
  muda = null,
  menosEMelhor = false,
}: {
  nome: string;
  valor: string | number;
  /** O número do mês anterior. Sem ele o cartão é de agora: não há passado para comparar. */
  antes?: string | number;
  muda?: number | null;
  menosEMelhor?: boolean;
}) {
  const t = useT();
  const bom = muda !== null && muda > 0 !== menosEMelhor;
  return (
    <div className="tcrm-cartao-inicio flex min-w-0 flex-col gap-2 rounded-xl border p-4">
      <dt className="text-sm text-text-muted">{nome}</dt>
      <dd className="text-2xl leading-none font-bold tracking-tight tabular-nums sm:text-[1.75rem]">
        {valor}
      </dd>
      <dd className="flex flex-wrap items-baseline gap-x-2 text-xs text-text-muted tabular-nums">
        {muda ? (
          <span className={cn("font-semibold", bom ? "text-success-fg" : "text-warning-fg")}>
            {muda > 0 ? "+" : "−"}
            {Math.abs(muda)}%
          </span>
        ) : null}
        <span>{antes === undefined ? t("agora") : `${t("antes")} ${antes}`}</span>
      </dd>
    </div>
  );
}

function PorConsultor({
  equipe,
  aoEscolher,
}: {
  equipe: ConsultorDoRelatorio[];
  aoEscolher: (id: string) => void;
}) {
  const t = useT();
  const colunas: Array<[string, (c: ConsultorDoRelatorio) => string | number]> = [
    [t("Leads recebidos"), (c) => c.leads],
    [t("Conversas respondidas"), (c) => c.conversas],
    [t("Tempo de resposta"), (c) => textoDaEspera(c.espera_seg, t)],
    [t("Esperando"), (c) => c.aguardando],
    [t("Aprovados"), (c) => c.aprovados],
    [t("Negados"), (c) => c.negados],
    [t("Vendas"), (c) => c.vendas],
    [t("Valor vendido"), (c) => dinheiro(c.valor_cents)],
  ];
  return (
    <Quadro titulo={t("Por consultor")} className="lg:col-span-3">
      <div className="-mx-5 overflow-x-auto px-5">
        <table className="w-full min-w-3xl text-right text-sm tabular-nums">
          <thead className="align-bottom text-xs text-text-muted">
            <tr>
              <th className="py-2 text-left font-medium">{t("Consultor")}</th>
              {colunas.map(([nome]) => (
                <th key={nome} className="py-2 pl-4 font-medium">
                  {nome}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {equipe.map((c) => (
              <tr key={c.user_id} className="border-t border-border">
                <td className="text-left">
                  <button
                    type="button"
                    onClick={() => aoEscolher(c.user_id)}
                    className="min-h-11 text-left font-medium underline-offset-4 hover:underline"
                  >
                    {c.pessoa.nome}
                  </button>
                </td>
                {colunas.map(([nome, ler]) => (
                  <td key={nome} className="pl-4">
                    {ler(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Quadro>
  );
}

export function PainelDeRelatorios({ consultorInicial }: { consultorInicial: string | null }) {
  const t = useT();
  const idioma = useTagDeIdioma();
  const [mes, setMes] = useState<string | null>(null);
  const [consultor, setConsultor] = useState<string | null>(consultorInicial);
  const { data, isError, isPlaceholderData } = useRelatorio(mes, consultor);

  const nomeDoMes = (m: string, comAno = false) =>
    new Date(`${m}-15T12:00:00Z`).toLocaleDateString(idioma, {
      month: "long",
      ...(comAno && { year: "numeric" }),
    });

  if (isError) {
    return (
      <p className="tcrm-cartao-inicio rounded-xl border p-8 text-center text-sm text-text-muted">
        {t("Não consegui carregar o relatório. Tente de novo em instantes.")}
      </p>
    );
  }
  if (!data) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-busy="true">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="tcrm-cartao-inicio h-28 animate-pulse rounded-xl border" />
        ))}
      </div>
    );
  }

  const a = data.atual.resumo;
  const b = data.anterior.resumo;
  const antes = nomeDoMes(data.mes_anterior);

  return (
    <div
      className={cn(
        "flex flex-col gap-4 transition-opacity duration-150",
        isPlaceholderData && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        {data.ve_equipe && (
          <Select
            value={consultor ?? EQUIPE}
            onValueChange={(v) => setConsultor(v === EQUIPE ? null : v)}
          >
            <SelectTrigger className="h-11 w-full sm:w-60" aria-label={t("Escolher consultor")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EQUIPE}>{t("Toda a equipe")}</SelectItem>
              {data.equipe.map((c) => (
                <SelectItem key={c.user_id} value={c.user_id}>
                  {c.pessoa.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex h-11 items-center rounded-md border border-border bg-surface">
          <button
            type="button"
            aria-label={t("Mês anterior")}
            onClick={() => setMes(somarMes(data.mes, -1))}
            className="tcrm-relatorio-seta"
          >
            <CaretLeft size={16} aria-hidden />
          </button>
          <span className="min-w-36 text-center text-sm font-medium" aria-live="polite">
            {nomeDoMes(data.mes, true)}
          </span>
          <button
            type="button"
            aria-label={t("Próximo mês")}
            disabled={data.eh_mes_atual}
            onClick={() => setMes(somarMes(data.mes, 1))}
            className="tcrm-relatorio-seta"
          >
            <CaretRight size={16} aria-hidden />
          </button>
        </div>
        <p className="text-sm text-text-muted">
          {t("Comparado com")} {antes}
          {data.eh_mes_atual ? `, ${t("até o dia")} ${data.ate_o_dia}` : ""}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Numero
          nome={t("Leads recebidos")}
          valor={a.leads}
          antes={b.leads}
          muda={mudanca(a.leads, b.leads)}
        />
        <Numero
          nome={t("Conversas respondidas")}
          valor={a.conversas}
          antes={b.conversas}
          muda={mudanca(a.conversas, b.conversas)}
        />
        <Numero
          nome={t("Tempo de resposta")}
          valor={textoDaEspera(a.espera_seg, t)}
          antes={textoDaEspera(b.espera_seg, t)}
          muda={mudanca(a.espera_seg, b.espera_seg)}
          menosEMelhor
        />
        <Numero nome={t("Esperando resposta")} valor={a.aguardando} />
        <Numero
          nome={t("Créditos aprovados")}
          valor={a.aprovados}
          antes={b.aprovados}
          muda={mudanca(a.aprovados, b.aprovados)}
        />
        <Numero
          nome={t("Créditos negados")}
          valor={a.negados}
          antes={b.negados}
          muda={mudanca(a.negados, b.negados)}
          menosEMelhor
        />
        <Numero
          nome={t("Vendas")}
          valor={a.vendas}
          antes={b.vendas}
          muda={mudanca(a.vendas, b.vendas)}
        />
        <Numero
          nome={t("Valor vendido")}
          valor={dinheiro(a.valor_cents)}
          antes={dinheiro(b.valor_cents)}
          muda={mudanca(a.valor_cents, b.valor_cents)}
        />
      </dl>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {data.ve_equipe && !consultor && (
          <PorConsultor equipe={data.equipe} aoEscolher={setConsultor} />
        )}
        <DiaADia dados={data} nomeAtual={nomeDoMes(data.mes)} nomeAntes={antes} />
        <Esperas atual={data.atual.faixas} antes={data.anterior.faixas} />
        <Horarios horas={data.atual.horas} />
        <div className="flex min-w-0 flex-col gap-4">
          <Credito aprovados={a.aprovados} negados={a.negados} />
          <Funil etapas={data.atual.etapas} />
        </div>
      </div>
      <p className="text-xs text-text-muted">
        {t("Resposta enviada pelo celular da loja conta para quem cuida da conversa.")}
      </p>
    </div>
  );
}
