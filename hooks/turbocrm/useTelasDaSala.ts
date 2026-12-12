"use client";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { sidebarGroups } from "@/lib/navigation/registry";
import { TELAS_DA_SALA } from "@/lib/turbocrm/sala-de-vendas";

/** Os endereços que a pessoa pode abrir: papel, módulos e interface da organização, como no menu. */
export function useDestinosVisiveis(): Set<string> {
  const { user, activeOrg } = useAuth();
  const plataforma = user.is_platform_admin && !user.support;
  const papel = activeOrg?.role ?? null;
  const modulos = activeOrg?.modulos_ligados ?? [];
  const capacidades = activeOrg?.capacidades_ligadas ?? [];
  const interfaceDaOrg = activeOrg?.interface_settings;
  return new Set<string>([
    ...destinosDaInterface(interfaceDaOrg, plataforma, papel, modulos, capacidades).map((d) => d.href),
    // Os hubs (Relatórios, Configurações): aparecem quando o grupo tem algum destino.
    ...sidebarGroups(plataforma, papel, interfaceDaOrg, modulos, capacidades).flatMap((g) =>
      g.group.hub ? [g.group.hub.href] : [],
    ),
  ]);
}

/** As telas da Sala de vendas que a pessoa pode abrir. O Catálogo é de todos, como no menu. */
export function useTelasDaSala() {
  const visiveis = useDestinosVisiveis();
  return TELAS_DA_SALA.filter((x) => x.href === "/app/products" || visiveis.has(x.href));
}
