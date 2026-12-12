/** "45 min", "3 h 20 min", "2 dias": o tempo que um cliente esperou, como se fala. */
export function textoDaEspera(segundos: number | null, t: (texto: string) => string): string {
  if (segundos === null) return "—";
  const min = Math.round(segundos / 60);
  if (min < 1) return t("menos de 1 min");
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  return `${Math.round(h / 24)} ${t("dias")}`;
}

/** Quanto mudou em relação ao mês anterior, em %. `null` quando não há base para a conta. */
export function mudanca(agora: number | null, antes: number | null): number | null {
  if (agora === null || !antes) return null;
  return Math.round(((agora - antes) / antes) * 100);
}
