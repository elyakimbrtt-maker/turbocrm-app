import { describe, expect, it } from "vitest";

import { levarTarefasEConversas, type CardPassado } from "./acompanha-o-dono";

function banco() {
  const chamadas: Array<{ tabela: string; passos: unknown[][] }> = [];
  const admin = {
    auth: { admin: { getUserById: async () => ({ data: { user: { user_metadata: { full_name: "Bia" } } } }) } },
    from(tabela: string) {
      const passos: unknown[][] = [];
      chamadas.push({ tabela, passos });
      const q: Record<string, unknown> = {};
      for (const p of ["update", "insert", "eq", "in", "or", "select"]) {
        q[p] = (...a: unknown[]) => {
          passos.push([p, ...a]);
          return q;
        };
      }
      q.then = (f: (v: unknown) => unknown) =>
        Promise.resolve({ data: tabela === "conversations" ? [{ id: "v1" }] : null, error: null }).then(f);
      return q;
    },
  };
  return { admin: admin as never, chamadas };
}

const card = (c: Partial<CardPassado>): CardPassado => ({ id: "l1", contact_id: "c1", owner_user_id: "velho", status: "open", ...c });
const passar = async (cards: CardPassado[]) => {
  const { admin, chamadas } = banco();
  await levarTarefasEConversas(admin, { organizationId: "o1", atorId: "g1", novoDono: "novo", cards });
  return chamadas;
};

describe("levarTarefasEConversas", () => {
  it("leva só o que era do dono anterior, dentro da empresa", async () => {
    const chamadas = await passar([card({})]);
    expect(chamadas.map((c) => c.tabela)).toEqual(["crm_tasks", "conversations", "conversation_assignment_events"]);
    for (const c of chamadas.slice(0, 2)) expect(c.passos).toContainEqual(["eq", "organization_id", "o1"]);
    expect(chamadas[0]!.passos).toContainEqual(["eq", "assigned_to", "velho"]);
    expect(chamadas[0]!.passos).toContainEqual(["in", "status", ["pending", "in_progress"]]);
    expect(chamadas[1]!.passos).toContainEqual(["eq", "assigned_to_user_id", "velho"]);
  });
  it("não mexe no status nem na IA da conversa", async () => {
    const [, conversas] = await passar([card({})]);
    const escrito = conversas!.passos.find(([p]) => p === "update")![1] as object;
    expect(Object.keys(escrito)).not.toEqual(expect.arrayContaining(["status"]));
    expect(escrito).not.toHaveProperty("bot_silenced_until");
  });
  it("card sem dono, encerrado ou que já era do novo não leva nada", async () => {
    expect(await passar([card({ owner_user_id: null }), card({ status: "won" }), card({ owner_user_id: "novo" })])).toEqual([]);
  });
});
