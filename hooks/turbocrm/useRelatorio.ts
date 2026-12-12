"use client";

/** TurboCRM — a prévia do card do Início e o relatório do mês. */
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";
import type { PreviaDoRelatorio, RespostaDoRelatorio } from "@/lib/turbocrm/relatorio";

export function usePreviaDoRelatorio(ligado: boolean) {
  return useQuery({
    queryKey: ["turbocrm", "relatorio", "previa"],
    queryFn: async () =>
      (await apiClient.get<{ data: PreviaDoRelatorio }>("/api/v1/relatorio/previa")).data,
    enabled: ligado,
    refetchInterval: 2 * 60_000,
    staleTime: 60_000,
  });
}

export function useRelatorio(mes: string | null, consultor: string | null) {
  const q = new URLSearchParams();
  if (mes) q.set("mes", mes);
  if (consultor) q.set("consultor", consultor);
  return useQuery({
    queryKey: ["turbocrm", "relatorio", q.toString()],
    queryFn: async () =>
      (await apiClient.get<{ data: RespostaDoRelatorio }>(`/api/v1/relatorio?${q}`)).data,
    refetchInterval: 2 * 60_000,
    placeholderData: (anterior) => anterior,
  });
}
