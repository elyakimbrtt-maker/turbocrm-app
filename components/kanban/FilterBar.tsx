"use client";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/hooks/i18n/useT";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PontoDaEtiqueta } from "@/components/tags/PontoDaEtiqueta";
import { useActiveOrg, useUser } from "@/hooks/auth/AuthProvider";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { ROLE_RANK } from "@/lib/auth/types";
import { separarModelos } from "@/lib/turbocrm/modelo-de-interesse";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useAssignableAgents } from "@/hooks/kanban/useAssignableAgents";
import type { Lead, OwnerKind } from "@/lib/types/leads";
import { marcadoresDoCard } from "@/lib/kanban/marcadores-do-card";
import { LerConversasAntigas } from "./LerConversasAntigas";
import { OwnerBadge } from "./OwnerBadge";
import {
  agentOwnerFilter,
  marcadoresDoFiltro,
  mesDoLead,
  parseAgentOwnerFilter,
  type LeadFilters,
} from "@/lib/kanban/filters";
import { categoriaDoMotivo } from "@/lib/leads/motivos-de-perda-do-funil";
import { rotuloDoMotivoDePerda } from "@/lib/schemas/leads";
import { cn } from "@/lib/utils";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

interface FilterBarProps {
  filters: LeadFilters;
  onChange: (next: LeadFilters) => void;
  leads: Lead[];
  /**
   * O `settings` do funil do quadro (issue #1537) — é dele que sai a categoria
   * de cada motivo, que não é coluna do lead nem está no card. Sem isto o filtro
   * de categoria não teria o que oferecer.
   */
  settings?: Record<string, unknown>;
  /**
   * TurboCRM: na Lista o quadro não é lido; abrir moto ou mês é o que pede os
   * negócios, porque é deles que saem as opções.
   */
  onPrecisaDosLeads?: () => void;
  /** TurboCRM: quantos negócios o filtro achou; aparece junto de "Limpar filtros". */
  achados?: number;
  /** TurboCRM: marca todos os abertos que o filtro achou, para a ação em lote. */
  onSelecionarTodos?: () => void;
}

const CREDITOS: Array<{ value: LeadFilters["credito"]; label: string }> = [
  { value: undefined, label: "Todos" },
  { value: "aprovado", label: "Aprovados" },
  { value: "negativado", label: "Negativados" },
];

/** Quantas vezes cada valor aparece, do mais citado para o menos. */
function contar(valores: string[]): Array<[string, number]> {
  const n = new Map<string, number>();
  for (const v of valores) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
}

const STATUS_OPTIONS: Array<{ value: NonNullable<LeadFilters["status"]>; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "open", label: "Abertos" },
  { value: "won", label: "Ganhos" },
  { value: "lost", label: "Perdidos" },
];

export function FilterBar({ filters, onChange, leads, settings, onPrecisaDosLeads, achados, onSelecionarTodos }: FilterBarProps) {
  const t = useT();
  const user = useUser();
  const papel = useActiveOrg()?.role;
  const idioma = useTagDeIdioma();
  const [maisFiltros, setMaisFiltros] = useState(false);
  const { data: members } = useAssignableMembers(true);
  const { data: agents } = useAssignableAgents(true);
  const [searchInput, setSearchInput] = useState(filters.search ?? "");

  // Debounce search 250ms
  useEffect(() => {
    const t = setTimeout(() => {
      if ((filters.search ?? "") !== searchInput) {
        onChange({ ...filters, search: searchInput });
      }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  /**
   * Quem OFERECE lê a MESMA regra de quem FILTRA (`applyFilters`) — ver
   * lib/kanban/marcadores-do-card.ts. Antes eram só `l.tags`, a caixa do
   * negócio: o marcador escrito no CONTATO não aparecia aqui nem casava lá.
   *
   * A varredura alcança o funil inteiro: a rota do quadro devolve todos os
   * cards de uma vez, sem paginar.
   */
  const tagOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) for (const t of marcadoresDoCard(l)) set.add(t);
    return Array.from(set).sort();
  }, [leads]);

  const filteredAgentId = parseAgentOwnerFilter(filters.owner);

  /**
   * Responsáveis atribuíveis numa lista única — humanos e agentes ordenados
   * juntos. O dono de um lead é UM campo; quem pode ser dono aparece numa lista
   * só. A distinção é geométrica (avatar), nunca posicional.
   */
  const assignees = useMemo(() => {
    type Row = {
      key: string;
      owner: string;
      name: string;
      kind: OwnerKind;
      version: number | null;
    };
    const rows: Row[] = [
      ...(members ?? [])
        .filter((m) => m.user_id !== user.id)
        .map((m) => ({
          key: `u:${m.user_id}`,
          owner: m.user_id,
          name: rotuloDoMembro(m, t),
          kind: "user" as OwnerKind,
          version: null,
        })),
      ...(agents ?? []).map((a) => ({
        key: `a:${a.agent_id}`,
        owner: agentOwnerFilter(a.agent_id),
        name: a.name,
        kind: "ai" as OwnerKind,
        version: a.version_number,
      })),
    ];
    return rows.sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));
  }, [members, agents, user.id, t]);
  const ownerLabel =
    filters.owner === "unassigned"
      ? t("Sem responsável")
      : !filters.owner || filters.owner === "any"
        ? t("Todos")
        : filteredAgentId
          ? (agents?.find((a) => a.agent_id === filteredAgentId)?.name ?? t("Agente"))
          : filters.owner === user.id
            ? t("Eu")
            : (members?.find((m) => m.user_id === filters.owner)?.full_name ??
              t("Responsável"));

  const statusLabel = t(
    STATUS_OPTIONS.find((o) => o.value === (filters.status ?? "all"))?.label ?? "Todos",
  );

  // ⚠️ O RÓTULO DO GATILHO RESUME, E NÃO CORTA O FILTRO (#1274). O nome da
  // primeira etiqueta e o resto viram contagem: o que importa na tela é que há
  // filtro com DUAS etiquetas, e não qual é a segunda — ela está no menu, com a
  // caixa marcada. Uma etiqueta só mostra o nome dela, como sempre.
  const marcadoresEscolhidos = marcadoresDoFiltro(filters.tag);
  const tagLabel =
    marcadoresEscolhidos.length === 0
      ? t("Tag: todas")
      : marcadoresEscolhidos.length === 1
        ? `${t("Tag")}: ${marcadoresEscolhidos[0]}`
        : `${t("Tag")}: ${marcadoresEscolhidos[0]} +${marcadoresEscolhidos.length - 1}`;
  const alternaEtiqueta = (tag: string) => {
    const escolhida = marcadoresEscolhidos.includes(tag);
    const proximas = escolhida
      ? marcadoresEscolhidos.filter((m) => m !== tag)
      : [...marcadoresEscolhidos, tag];
    onChange({
      ...filters,
      tag: proximas.length === 0 ? undefined : proximas,
      // O modo só faz sentido com DUAS: `?tag=vip&modo=ou` é um link que não
      // significa nada, e a chave de cache/url mudaria à toa.
      tagMode: proximas.length > 1 ? filters.tagMode : undefined,
    });
  };

  /**
   * Motivo e categoria da perda (issue #1537). As opções vêm do que ESTÁ no
   * quadro, não do cadastro: um motivo que nenhum card tem nunca acharia nada.
   * A categoria resolve pela MESMA régua de quem filtra (`applyFilters` →
   * `categoriaDoMotivo`), porque filtrar por uma regra e mostrar por outra é o
   * defeito que o filtro de marcador já teve.
   */
  const motivosPerdidos = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) if (l.status === "lost" && l.lost_reason) set.add(l.lost_reason);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [leads]);
  const categoriasPerdidas = useMemo(() => {
    const set = new Set<string>();
    for (const motivo of motivosPerdidos) {
      const categoria = categoriaDoMotivo(motivo, settings);
      if (categoria) set.add(categoria);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [motivosPerdidos, settings]);
  /** Só com a aba em Perdidos: fora dela os dois filtros esconderiam tudo. */
  const mostraPerda = (filters.status ?? "all") === "lost" && motivosPerdidos.length > 0;
  // Canônico vira o rótulo traduzido; motivo próprio do funil é dado e sai como está.
  const rotuloDoMotivo = (motivo: string) => {
    const rotulo = rotuloDoMotivoDePerda(motivo);
    return rotulo === motivo ? motivo : t(rotulo);
  };
  const motivoLabel = filters.lostReason ? rotuloDoMotivo(filters.lostReason) : t("Todos");
  const categoriaLabel = filters.lostCategory ?? t("Todas");

  const motos = filters.motos ?? [];
  const opcoesDeMoto = useMemo(() => contar(leads.flatMap((l) => separarModelos(l.contact_moto))), [leads]);
  const alternaMoto = (moto: string) => {
    const proximas = motos.includes(moto) ? motos.filter((m) => m !== moto) : [...motos, moto];
    onChange({ ...filters, motos: proximas.length > 0 ? proximas : undefined });
  };
  // Os meses que existem dentro do que já foi escolhido, do mais novo para o mais antigo.
  const opcoesDeMes = useMemo(
    () =>
      contar(
        leads
          .filter((l) => !filters.credito || l.contact_credito === filters.credito)
          .filter((l) => !filters.status || filters.status === "all" || l.status === filters.status)
          .map((l) => mesDoLead(l, { credito: filters.credito, status: filters.status }))
          .filter((m): m is string => m !== null),
      ).sort((a, b) => b[0].localeCompare(a[0])),
    [leads, filters.credito, filters.status],
  );
  const nomeDoMes = (mes: string) => {
    const [ano, m] = mes.split("-").map(Number);
    return new Intl.DateTimeFormat(idioma, { month: "long", year: "numeric" }).format(new Date(ano!, m! - 1, 1));
  };
  // O mês muda de pergunta conforme o filtro, então o menu diz qual é.
  const perguntaDoMes =
    filters.credito === "aprovado"
      ? t("Aprovados no mês")
      : filters.credito === "negativado"
        ? t("Negativados no mês")
        : filters.status === "won" || filters.status === "lost"
          ? t("Fechados no mês")
          : t("Entraram no mês");
  const avancadosAtivos =
    (!!filters.status && filters.status !== "all") || marcadoresEscolhidos.length > 0 || !!filters.overdueOnly;
  const mostraAvancados = maisFiltros || avancadosAtivos;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="search"
        placeholder={t("Buscar por nome ou telefone")}
        value={searchInput}
        onChange={(e) => setSearchInput(e.target.value)}
        className="h-9 w-full sm:w-56"
      />

      <div className="flex rounded-lg border border-border p-0.5" role="group" aria-label={t("Situação do crédito")}>
        {CREDITOS.map((c) => (
          <button
            key={c.label}
            type="button"
            aria-pressed={filters.credito === c.value}
            // O mês é de outra data quando o crédito muda: some junto, senão a lista zera sem motivo.
            onClick={() => onChange({ ...filters, credito: c.value, mes: undefined })}
            data-testid={`filtro-credito-${c.value ?? "todos"}`}
            className={cn(
              "h-8 rounded-md px-3 text-sm transition-colors",
              filters.credito === c.value ? "bg-surface-elevated font-medium text-text" : "text-text-muted hover:text-text",
            )}
          >
            {t(c.label)}
          </button>
        ))}
      </div>

      <DropdownMenu onOpenChange={(v) => v && onPrecisaDosLeads?.()}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" data-testid="filtro-moto" className={cn(motos.length > 0 && "border-border-strong")}>
            {t("Moto")}: {motos.length === 0 ? t("todas") : motos.length === 1 ? motos[0] : `${motos[0]} +${motos.length - 1}`}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          <DropdownMenuItem onClick={() => onChange({ ...filters, motos: undefined })}>{t("Todas")}</DropdownMenuItem>
          <DropdownMenuSeparator />
          {opcoesDeMoto.length === 0 ? (
            <p className="max-w-56 px-2 py-1.5 text-xs text-text-muted">{t("Nenhum cliente com moto anotada ainda.")}</p>
          ) : null}
          {opcoesDeMoto.map(([moto, n]) => (
            <DropdownMenuCheckboxItem
              key={moto}
              checked={motos.includes(moto)}
              onCheckedChange={() => alternaMoto(moto)}
              onSelect={(e) => e.preventDefault()}
            >
              <span className="mr-4">{moto}</span>
              <span className="ml-auto text-xs tabular-nums text-text-subtle">{n}</span>
            </DropdownMenuCheckboxItem>
          ))}
          {papel && ROLE_RANK[papel] >= ROLE_RANK.manager ? (
            <>
              <DropdownMenuSeparator />
              <LerConversasAntigas />
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu onOpenChange={(v) => v && onPrecisaDosLeads?.()}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" data-testid="filtro-mes" className={cn(filters.mes && "border-border-strong")}>
            {t("Mês")}: {filters.mes ? nomeDoMes(filters.mes) : t("todos")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          <DropdownMenuLabel>{perguntaDoMes}</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onChange({ ...filters, mes: undefined })}>{t("Todos")}</DropdownMenuItem>
          <DropdownMenuSeparator />
          {opcoesDeMes.map(([mes, n]) => (
            <DropdownMenuItem key={mes} onClick={() => onChange({ ...filters, mes })} data-testid={`filtro-mes-${mes}`}>
              <span className="mr-4 first-letter:uppercase">{nomeDoMes(mes)}</span>
              <span className="ml-auto text-xs tabular-nums text-text-subtle">{n}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            {t("Responsável")}: {ownerLabel}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>{t("Responsável")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => onChange({ ...filters, owner: "any" })}>
            {t("Todos")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onChange({ ...filters, owner: "unassigned" })}>
            {t("Sem responsável")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onChange({ ...filters, owner: user.id })}>
            {t("Eu")}
          </DropdownMenuItem>
          {/*
            Humanos e agentes numa lista SÓ, ordenados juntos por nome. Não existe
            separador entre eles: separador agrupa, e agrupar comunica "as pessoas,
            e depois também os bots" — segregação por posição, que é a mesma ideia
            do badge "AI" colorido que o contrato de UI proíbe. Quem distingue é o
            avatar (disco preenchido = humano, círculo vazado com anel = agente),
            reusando o OwnerBadge do card para os dois não divergirem.
            O separador ACIMA (linha do "Eu") fica: ele divide as opções meta
            (Todos / Sem responsável / Eu) das pessoas, e ali agrupar está certo.
          */}
          {assignees.length > 0 && (
            <>
              <DropdownMenuSeparator />
              {assignees.map((a) => (
                <DropdownMenuItem key={a.key} onClick={() => onChange({ ...filters, owner: a.owner })}>
                  <OwnerBadge
                    ownerKind={a.kind}
                    ownerName={a.name}
                    agentVersion={a.version}
                  />
                </DropdownMenuItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        variant="ghost"
        size="sm"
        aria-expanded={mostraAvancados}
        onClick={() => setMaisFiltros((v) => !v)}
        className={cn(avancadosAtivos && "hidden")}
        data-testid="mais-filtros"
      >
        {mostraAvancados ? t("Menos filtros") : t("Mais filtros")}
      </Button>

      {mostraAvancados ? (
      <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            {t("Status")}: {statusLabel}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {STATUS_OPTIONS.map((o) => (
            <DropdownMenuItem
              key={o.value}
              onClick={() => onChange({ ...filters, status: o.value, mes: undefined })}
            >
              {t(o.label)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {mostraPerda ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                {t("Motivo")}: {motivoLabel}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onClick={() => onChange({ ...filters, lostReason: undefined })}>
                {t("Todos")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {motivosPerdidos.map((motivo) => (
                <DropdownMenuItem
                  key={motivo}
                  onClick={() => onChange({ ...filters, lostReason: motivo })}
                >
                  {rotuloDoMotivo(motivo)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {categoriasPerdidas.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  {t("Categoria")}: {categoriaLabel}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem
                  onClick={() => onChange({ ...filters, lostCategory: undefined })}
                >
                  {t("Todas")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {categoriasPerdidas.map((categoria) => (
                  <DropdownMenuItem
                    key={categoria}
                    onClick={() => onChange({ ...filters, lostCategory: categoria })}
                  >
                    {categoria}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={tagOptions.length === 0}>
            {marcadoresEscolhidos[0] ? (
              <PontoDaEtiqueta tag={marcadoresEscolhidos[0]} className="mr-2" />
            ) : null}
            {tagLabel}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onClick={() => onChange({ ...filters, tag: undefined, tagMode: undefined })}
          >
            {t("Todas")}
          </DropdownMenuItem>
          {/* O E/OU só aparece com DUAS etiquetas. Com uma só o parâmetro não
              muda o resultado — e um controle que não muda nada é pior do que
              nenhum. */}
          {marcadoresEscolhidos.length > 1 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup
                value={filters.tagMode === "ou" ? "ou" : "e"}
                onValueChange={(modo) =>
                  onChange({ ...filters, tagMode: modo === "ou" ? "ou" : undefined })
                }
              >
                <DropdownMenuRadioItem value="e">{t("Todas (E)")}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="ou">{t("Qualquer uma (OU)")}</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </>
          )}
          <DropdownMenuSeparator />
          {/* Checkbox, e não item comum: `DropdownMenuCheckboxItem` marca e NÃO
              fecha o menu, que é o que permite escolher a segunda etiqueta sem
              reabrir o menu. O `onSelect` com `preventDefault` trava esse
              comportamento, porque o item de checkbox fecha por padrão. */}
          {tagOptions.map((tag) => (
            <DropdownMenuCheckboxItem
              key={tag}
              checked={marcadoresEscolhidos.includes(tag)}
              onCheckedChange={() => alternaEtiqueta(tag)}
              onSelect={(e) => e.preventDefault()}
            >
              <PontoDaEtiqueta tag={tag} className="mr-2" />
              {tag}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <label
        className={cn(
          "flex cursor-pointer select-none items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm",
          filters.overdueOnly && "border-accent bg-accent/10",
        )}
      >
        <input
          type="checkbox"
          checked={!!filters.overdueOnly}
          onChange={(e) => onChange({ ...filters, overdueOnly: e.target.checked })}
        />
        {t("Apenas atrasados")}
      </label>
      </>
      ) : null}

      {(filters.search ||
        filters.owner ||
        marcadoresEscolhidos.length > 0 ||
        filters.overdueOnly ||
        filters.lostReason ||
        filters.lostCategory ||
        filters.credito ||
        motos.length > 0 ||
        filters.mes ||
        (filters.status && filters.status !== "all")) && (
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchInput("");
              onChange({ status: "all" });
            }}
          >
            {t("Limpar filtros")}
          </Button>
          {achados !== undefined ? (
            <span role="status" className="text-sm tabular-nums text-text-muted" data-testid="filtro-achados">
              {achados === 1 ? t("1 encontrado") : t("{n} encontrados").replace("{n}", String(achados))}
            </span>
          ) : null}
          {onSelecionarTodos && (
            <Button size="sm" variant="ghost" data-testid="selecionar-todos-do-filtro" onClick={onSelecionarTodos}>
              {t("Selecionar todos")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
