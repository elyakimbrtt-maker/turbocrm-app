/**
 * TurboCRM: ao passar cards de um consultor para outro, o que era do ANTERIOR
 * nesses clientes vai junto: tarefas por fazer e as conversas que o gatilho do
 * banco (9907) deixa para trás — as encerradas, que reabririam na mão de quem
 * saiu, e as que a IA atende. Nestas só muda o dono: ninguém reabre nem cala a IA.
 * O que é de uma terceira pessoa fica como está.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface CardPassado {
  id: string;
  contact_id: string | null;
  owner_user_id: string | null;
  status: string | null;
}

/** `admin` é service role: todo acesso aqui leva a organização da sessão de quem chamou. */
export async function levarTarefasEConversas(
  admin: SupabaseClient,
  p: { organizationId: string; atorId: string; novoDono: string; cards: readonly CardPassado[] },
): Promise<void> {
  const porDono = new Map<string, CardPassado[]>();
  for (const c of p.cards) {
    if (c.status !== "open" || !c.owner_user_id || c.owner_user_id === p.novoDono) continue;
    porDono.set(c.owner_user_id, [...(porDono.get(c.owner_user_id) ?? []), c]);
  }
  if (porDono.size === 0) return;

  const { data: novo } = await admin.auth.admin.getUserById(p.novoDono);
  const nome = (novo?.user?.user_metadata?.full_name as string | undefined) ?? null;

  for (const [anterior, cards] of porDono) {
    const contatos = cards.flatMap((c) => (c.contact_id ? [c.contact_id] : []));
    const doCliente = [
      `lead_id.in.(${cards.map((c) => c.id).join(",")})`,
      ...(contatos.length > 0 ? [`contact_id.in.(${contatos.join(",")})`] : []),
    ].join(",");
    const tarefas = await admin
      .from("crm_tasks")
      .update({ assigned_to: p.novoDono })
      .eq("organization_id", p.organizationId)
      .eq("assigned_to", anterior)
      .in("status", ["pending", "in_progress"])
      .or(doCliente);
    if (tarefas.error) throw new Error(tarefas.error.message);
    if (contatos.length === 0) continue;

    const conversas = await admin
      .from("conversations")
      .update({
        assigned_to_user_id: p.novoDono,
        assigned_to_user_name: nome,
        assignee_kind: "user",
        assigned_at: new Date().toISOString(),
      })
      .eq("organization_id", p.organizationId)
      .eq("assigned_to_user_id", anterior)
      .in("contact_id", contatos)
      .select("id");
    if (conversas.error) throw new Error(conversas.error.message);
    const passadas = (conversas.data ?? []) as Array<{ id: string }>;
    if (passadas.length === 0) continue;
    const { error } = await admin.from("conversation_assignment_events").insert(
      passadas.map(({ id }) => ({
        organization_id: p.organizationId,
        conversation_id: id,
        from_user_id: anterior,
        to_user_id: p.novoDono,
        changed_by: p.atorId,
        reason: "transfer",
      })),
    );
    if (error) throw new Error(error.message);
  }
}
