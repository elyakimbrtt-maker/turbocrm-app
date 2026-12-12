import type { SupabaseClient } from "@supabase/supabase-js";

import { instanteDe, partesNoFuso } from "@/lib/agenda/fuso";

/** O começo e o fim (exclusivo) do dia da loja, no fuso dela. */
export function limitesDoDia(agora: Date, fuso: string) {
  const meiaNoite = (instante: Date) => {
    const { ano, mes, dia } = partesNoFuso(instante, fuso);
    return instanteDe({ ano, mes, dia, hora: 0 }, fuso);
  };
  const de = meiaNoite(agora);
  // 36 h depois da meia-noite é sempre o dia seguinte, mesmo em troca de horário de verão.
  const ate = meiaNoite(new Date(de.getTime() + 36 * 3_600_000));
  return { de, ate, dia: partesNoFuso(agora, fuso).dia };
}

/** Quantos compromissos de pé a pessoa tem hoje. Nunca derruba o Início: falhou, devolve null. */
export async function compromissosDeHoje(
  db: SupabaseClient,
  { orgId, userId, de, ate }: { orgId: string; userId: string; de: Date; ate: Date },
): Promise<number | null> {
  const { count, error } = await db
    .from("calendar_appointments")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("owner_user_id", userId)
    .in("status", ["pending", "confirmed"])
    .gte("starts_at", de.toISOString())
    .lt("starts_at", ate.toISOString());
  return error ? null : (count ?? 0);
}
