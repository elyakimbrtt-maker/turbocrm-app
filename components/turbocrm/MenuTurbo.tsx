"use client";

/**
 * O menu lateral do TurboCRM (Figma "TurboCRM · Inbox", nó 7:1429).
 *
 * Três grupos fixos — Atendimento, Comercial e Gestão — e um "Mais" recolhível
 * com todo o resto que a pessoa pode abrir. Quem decide O QUE a pessoa vê
 * continua sendo o produto: `destinosDaInterface` (papel, módulos, áreas da
 * organização) e `sidebarGroups` (o que sobe ao menu). Este arquivo só reagrupa
 * e renomeia; um destino fora do alcance do papel nunca aparece aqui.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType, type MouseEvent } from "react";

import { LogotipoDoProduto, SimboloDoProduto } from "@/components/branding/MarcaDoProduto";
import { ConnectionHealthDot } from "@/components/connections/ConnectionHealthDot";
import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { ContadorDeCasos } from "@/components/shell/ContadorDeCasos";
import { UserMenu } from "@/components/shell/UserMenu";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { marcaEhADoProduto } from "@/lib/branding";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { ROLE_RANK, type Role } from "@/lib/auth/types";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { sidebarGroups } from "@/lib/navigation/registry";
import {
  BookOpen,
  CalendarBlank,
  CaretDoubleLeft,
  CaretDoubleRight,
  CaretDown,
  ChartLineUp,
  DotsThree,
  Funnel,
  Gear,
  House,
  IdentificationCard,
  Inbox,
  Lightning,
  PuzzlePiece,
  SquaresFour,
  Storefront,
  Target,
  UsersThree,
} from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

type Icone = ComponentType<{ size?: number; weight?: "regular" | "fill"; "aria-hidden"?: boolean }>;

interface ItemTurbo {
  href: string;
  rotulo: string;
  icone: Icone;
  contador?: "fila" | "casos";
  saude?: boolean;
  /** Aparece para todo mundo, sem depender da interface da organização. */
  sempre?: boolean;
  /** Só para gestor (`manager`+), também sem depender da interface. */
  gestor?: boolean;
}

interface GrupoTurbo {
  id: string;
  rotulo: string;
  itens: ItemTurbo[];
}

/** A ordem e os nomes do Figma. Cada `href` é uma tela que já existe. */
const GRUPOS_TURBO: GrupoTurbo[] = [
  {
    // Início (feed + ranking) e o Workshop são de todos: vendedor e gestor.
    id: "inicio",
    rotulo: "Equipe",
    itens: [
      { href: "/app/inicio", rotulo: "Início", icone: House, sempre: true },
      { href: "/app/workshop", rotulo: "Workshop", icone: BookOpen, sempre: true },
    ],
  },
  {
    id: "atendimento",
    rotulo: "Atendimento",
    itens: [
      { href: "/app/inbox", rotulo: "Inbox", icone: Inbox, contador: "fila" },
      { href: "/app/contacts", rotulo: "Contatos", icone: IdentificationCard },
    ],
  },
  {
    id: "comercial",
    rotulo: "Comercial",
    itens: [
      { href: "/app/painel-gerente", rotulo: "Painel do gerente", icone: Target, gestor: true },
      { href: "/app/metrics", rotulo: "Dashboard", icone: SquaresFour },
      { href: "/app/kanban", rotulo: "Pipeline", icone: Funnel },
      { href: "/app/products", rotulo: "Catálogo", icone: Storefront, sempre: true },
      { href: "/app/agenda", rotulo: "Agenda", icone: CalendarBlank },
      { href: "/app/analise", rotulo: "Relatórios", icone: ChartLineUp },
    ],
  },
  {
    id: "gestao",
    rotulo: "Gestão",
    itens: [
      { href: "/app/settings/automacoes", rotulo: "Automações", icone: Lightning },
      { href: "/app/team", rotulo: "Equipe", icone: UsersThree },
      { href: "/app/connections", rotulo: "Integrações", icone: PuzzlePiece, saude: true },
      { href: "/app/settings", rotulo: "Configurações", icone: Gear },
    ],
  },
];

const HREFS_FIXOS = new Set(GRUPOS_TURBO.flatMap((g) => g.itens.map((i) => i.href)));
/** A Ajuda mora no botão (?) da barra do topo. */
const FORA_DO_MAIS = new Set(["/app/ajuda"]);
const CHAVE_MAIS_ABERTO = "turbocrm-menu-mais-aberto";

function ativo(pathname: string, href: string) {
  if (href === "/app/settings") return pathname === href;
  // O funil abre em /app/pipelines/<id>; o item do menu é o mesmo.
  if (href === "/app/kanban" && pathname.startsWith("/app/pipelines/")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MenuTurbo({
  collapsed,
  showCollapseControl = true,
  onNavigate,
  onToggle,
}: {
  collapsed: boolean;
  showCollapseControl?: boolean;
  onNavigate?: () => void;
  onToggle?: () => void;
}) {
  const t = useT();
  const caminho = usePathname();
  // O item acende no clique, sem esperar a tela nova chegar do servidor. Quando o
  // caminho muda, o palpite perde a validade sozinho e volta a valer a URL.
  const [indo, setIndo] = useState<{ href: string; de: string } | null>(null);
  const pathname = indo?.de === caminho ? indo.href : caminho;
  function aoClicar(e: MouseEvent, href: string) {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey) setIndo({ href, de: caminho });
    onNavigate?.();
  }
  const intencao = usePrefetchPorIntencao();
  const { user, activeOrg } = useAuth();
  const brand = useMarcaDaInstalacao();

  const plataforma = user.is_platform_admin && !user.support;
  const papel = activeOrg?.role ?? null;
  const eGestor = plataforma || (papel ? ROLE_RANK[papel as Role] >= ROLE_RANK.manager : false);
  const modulos = activeOrg?.modulos_ligados ?? [];
  const capacidades = activeOrg?.capacidades_ligadas ?? [];

  const visiveis = new Set(
    destinosDaInterface(activeOrg?.interface_settings, plataforma, papel, modulos, capacidades).map(
      (d) => d.href,
    ),
  );
  // Configurações é o hub do grupo da organização: a regra de quem o vê é a
  // mesma do menu original (o hub aparece quando o grupo tem algum destino).
  const doMenuOriginal = sidebarGroups(
    plataforma,
    papel,
    activeOrg?.interface_settings,
    modulos,
    capacidades,
  );
  for (const g of doMenuOriginal) if (g.group.hub) visiveis.add(g.group.hub.href);

  const grupos = GRUPOS_TURBO.map((g) => ({
    ...g,
    itens: g.itens.filter((i) => (i.gestor ? eGestor : i.sempre || visiveis.has(i.href))),
  })).filter((g) => g.itens.length > 0);

  // "Mais": tudo o que o menu original mostraria (destinos e hubs "Ver tudo"),
  // menos o que já está nos três grupos de cima.
  const mais: ItemTurbo[] = [];
  const vistos = new Set<string>();
  for (const { group, items } of doMenuOriginal) {
    const candidatos = [
      ...items.map((d) => ({
        href: d.href,
        rotulo: d.label,
        icone: d.icon as Icone,
        contador: d.contador === "casos" ? ("casos" as const) : undefined,
        saude: !!d.healthDot,
      })),
      ...(group.hub ? [{ href: group.hub.href, rotulo: group.hub.label, icone: DotsThree as Icone }] : []),
    ];
    for (const c of candidatos) {
      if (HREFS_FIXOS.has(c.href) || FORA_DO_MAIS.has(c.href) || vistos.has(c.href)) continue;
      vistos.add(c.href);
      mais.push(c);
    }
  }

  const [maisAberto, setMaisAberto] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência do navegador, lida depois do mount (mesmo padrão do menu original)
      if (window.localStorage.getItem(CHAVE_MAIS_ABERTO) === "1") setMaisAberto(true);
    } catch {
      // Storage bloqueado: o "Mais" começa fechado.
    }
  }, []);
  const maisTemAtivo = mais.some((i) => ativo(pathname, i.href));
  const mostrarMais = maisAberto || maisTemAtivo;
  function alternarMais() {
    setMaisAberto((antes) => {
      const depois = !antes;
      try {
        window.localStorage.setItem(CHAVE_MAIS_ABERTO, depois ? "1" : "0");
      } catch {
        // Vale só nesta sessão.
      }
      return depois;
    });
  }

  // Logo: o mesmo par claro/escuro do menu original.
  const nome = activeOrg?.marca?.nome ?? brand.name;
  const logo = activeOrg?.marca?.logoUrl || brand.logoUrl;
  const logoEscuro =
    activeOrg?.marca?.logoDarkUrl !== undefined
      ? activeOrg.marca.logoDarkUrl
      : activeOrg?.marca?.logoUrl
        ? null
        : brand.logoDarkUrl;
  const marcaDoProduto = marcaEhADoProduto({ name: nome, logoUrl: logo ?? null });

  function renderItem(item: ItemTurbo) {
    const estaAtivo = ativo(pathname, item.href);
    const Icone = item.icone;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          {...intencao(item.href)}
          title={collapsed ? t(item.rotulo) : undefined}
          aria-current={estaAtivo ? "page" : undefined}
          onClick={(e) => aoClicar(e, item.href)}
          data-ativo={estaAtivo ? "" : undefined}
          className="tcrm-menu-item relative flex h-11 items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-sm md:h-9"
        >
          <Icone size={18} weight={estaAtivo ? "fill" : "regular"} aria-hidden />
          <span className="tcrm-menu-rotulo">{t(item.rotulo)}</span>
          {item.saude && (
            <ConnectionHealthDot className={cn(collapsed ? "absolute top-2 right-2" : "ml-auto")} />
          )}
          {item.contador === "fila" && <ContadorDaFila compacto={collapsed} />}
          {item.contador === "casos" && <ContadorDeCasos compacto={collapsed} />}
        </Link>
      </li>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex h-16 shrink-0 items-center overflow-hidden px-5 [&>img]:shrink-0", collapsed && "justify-center px-0")}>
        {(logo || logoEscuro) && !collapsed ? (
          <>
            {/* <img> e não next/image: a URL vem de quem hospeda (ver o menu original). */}
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt={nome}
                className={cn("h-8 w-auto max-w-[10rem] object-contain object-left", logoEscuro && "dark:hidden")}
              />
            ) : null}
            {logoEscuro ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoEscuro}
                alt={nome}
                className="hidden h-8 w-auto max-w-[10rem] object-contain object-left dark:block"
              />
            ) : null}
          </>
        ) : marcaDoProduto ? (
          collapsed ? (
            <SimboloDoProduto nome={nome} className="h-8 w-8" />
          ) : (
            <LogotipoDoProduto nome={nome} className="h-9 w-auto" />
          )
        ) : (
          <span className="truncate text-lg font-bold" title={nome}>
            {collapsed ? ([...nome][0]?.toUpperCase() ?? brand.initial) : nome}
          </span>
        )}
      </div>

      <nav
        aria-label={t("Navegação principal")}
        data-recolhido={collapsed ? "" : undefined}
        className="tcrm-menu-rola min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-3 pb-4"
      >
        {grupos.map((g) => (
          <div key={g.id}>
            <h2 className="tcrm-menu-rotulo mb-1.5 px-2.5 text-xs text-text-subtle">{t(g.rotulo)}</h2>
            <ul className="space-y-0.5">
              {g.itens.map(renderItem)}
            </ul>
          </div>
        ))}

        {mais.length > 0 && (
          <div>
            <button
              type="button"
              onClick={alternarMais}
              aria-expanded={mostrarMais}
              title={collapsed ? t("Mais") : undefined}
              className="tcrm-menu-item flex h-11 w-full items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-sm md:h-9"
            >
              <DotsThree size={18} weight="regular" aria-hidden />
              <span className="tcrm-menu-rotulo">{t("Mais")}</span>
              {!collapsed && (
                <CaretDown
                  size={12}
                  aria-hidden
                  className={cn("ml-auto transition-transform duration-base", !mostrarMais && "-rotate-90")}
                />
              )}
            </button>
            <div className="tcrm-abre" data-aberto={mostrarMais ? "" : undefined} inert={!mostrarMais}>
              <ul className="min-h-0 space-y-0.5 overflow-hidden">{mais.map(renderItem)}</ul>
            </div>
          </div>
        )}
      </nav>

      <div className="space-y-1 border-t border-border p-3">
        {showCollapseControl && (
          <button
            type="button"
            onClick={onToggle}
            data-recolhido={collapsed ? "" : undefined}
            className="tcrm-menu-item flex w-full items-center gap-2.5 overflow-hidden rounded-lg px-2.5 py-2 text-xs"
            aria-label={collapsed ? t("Expandir menu") : t("Recolher menu")}
          >
            {collapsed ? (
              <CaretDoubleRight size={16} aria-hidden />
            ) : (
              <CaretDoubleLeft size={16} aria-hidden />
            )}
            <span className="tcrm-menu-rotulo">{t("Recolher menu")}</span>
          </button>
        )}
        <UserMenu variante="cartao" compacto={collapsed} />
      </div>
    </div>
  );
}
