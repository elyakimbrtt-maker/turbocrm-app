import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  papel: vi.fn(),
  suporte: vi.fn(),
  limite: vi.fn(),
  lerPedido: vi.fn(),
  contatos: vi.fn(),
  tabelas: {} as Record<string, unknown[]>,
  escritas: [] as string[],
}));

function banco() {
  return {
    from(tabela: string) {
      const linhas = () => m.tabelas[tabela] ?? [];
      const q: Record<string, unknown> = {};
      for (const passo of ["select", "eq", "is", "in", "not", "neq", "order", "range", "limit"]) q[passo] = () => q;
      for (const escrita of ["insert", "update", "delete", "upsert"]) {
        q[escrita] = () => {
          m.escritas.push(tabela);
          return q;
        };
      }
      q.maybeSingle = async () => ({ data: linhas()[0] ?? null, error: null });
      q.then = (resolver: (v: unknown) => unknown) => Promise.resolve({ data: linhas(), error: null }).then(resolver);
      return q;
    },
    auth: { admin: { getUserById: async () => ({ data: { user: { user_metadata: { full_name: "Bia Souza" } } } }) } },
  };
}

vi.mock("@/lib/auth/require-role", () => ({ requireRole: m.papel }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: m.suporte }));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({ checkRateLimit: m.limite }));
vi.mock("@/lib/ai/skills/db", () => ({ getSkillsPool: () => ({}) }));
vi.mock("@/lib/agent-engine/edge/llm/credentials", () => ({ llmEdgeConfigFromEnv: () => ({}) }));
vi.mock("@/lib/env", () => ({ env: {} }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => banco() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => banco() }));
vi.mock("@/app/api/v1/contacts/_handler", () => ({ listContactsHandler: m.contatos }));
vi.mock("@/lib/turbocrm/assistente", async (original) => ({
  ...(await original<object>()),
  lerPedido: m.lerPedido,
}));

import { POST } from "./route";

const vazio = {
  resposta: "Ok.", responsavel: null, motos: null, credito: null, mes: null, situacao: null, atrasados: null,
  busca: null, tela: null, cliente: null, titulo: null, quando: null, etapa: null,
};
const pedir = async (acao: object, falas: unknown = [{ de: "pessoa", texto: "oi" }]) => {
  m.lerPedido.mockResolvedValue(acao && { ...vazio, ...acao });
  const r = await POST(new NextRequest("http://x/api/v1/assistente", { method: "POST", body: JSON.stringify({ falas }) }));
  return { status: r.status, corpo: await r.json() };
};

beforeEach(() => {
  vi.clearAllMocks();
  m.escritas.length = 0;
  m.suporte.mockResolvedValue(null);
  m.limite.mockResolvedValue({ allowed: true });
  m.papel.mockResolvedValue({
    ok: true,
    user: { id: "u1", idioma: "pt-BR", is_platform_admin: false },
    org: { orgId: "o1", role: "agent", timezone: "America/Belem", interface_settings: null },
  });
  m.contatos.mockResolvedValue({ contacts: [{ id: "c1", name: "Jonas Dias", display_name: "Jonas Dias" }] });
  m.tabelas = {
    crm_pipelines: [{ id: "p1", is_default: true }],
    crm_stages: [
      { id: "s1", name: "FOLLOW-UP", is_won: false, is_lost: false },
      { id: "s2", name: "VENDA", is_won: true, is_lost: false },
      { id: "s3", name: "VISITA AGENDADA", is_won: false, is_lost: false },
    ],
    crm_leads: [
      { id: "l1", contact_id: "c1", pipeline_id: "p1", stage_id: "s1", updated_at: "t", position_in_stage: 5000, contacts: { moto: "CG 160 Titan" } },
    ],
    user_organizations: [{ user_id: "u2" }],
  };
});

describe("POST /api/v1/assistente", () => {
  it("filtra a carteira de quem pediu pela família da moto", async () => {
    const { corpo } = await pedir({ acao: "filtrar", responsavel: "eu", motos: ["CG 160"] });
    const url = new URL(corpo.data.acao.href, "http://x");
    expect(url.pathname).toBe("/app/pipelines/p1");
    expect(url.searchParams.get("owner")).toBe("u1");
    expect(url.searchParams.getAll("moto")).toEqual(["CG 160 Titan"]);
  });

  it("colega que não existe não vira filtro sem responsável", async () => {
    const { corpo } = await pedir({ acao: "filtrar", responsavel: "Fulano" });
    expect(corpo.data.acao).toBeNull();
  });

  it("só abre tela que a pessoa tem no menu", async () => {
    expect((await pedir({ acao: "abrir_tela", tela: "/admin" })).corpo.data.acao).toBeNull();
    expect((await pedir({ acao: "abrir_tela", tela: "https://fora.example" })).corpo.data.acao).toBeNull();
    expect((await pedir({ acao: "abrir_tela", tela: "/app/tasks" })).corpo.data.acao.href).toBe("/app/tasks");
  });

  it("mudar de etapa e criar tarefa voltam como proposta, sem gravar nada", async () => {
    const mover = await pedir({ acao: "mover_card", cliente: "Jonas", etapa: "visita agendada" });
    expect(mover.corpo.data.acao).toMatchObject({ tipo: "mover", etapa: { id: "s3" }, posicao: 4000, clientes: [{ lead_id: "l1" }] });
    const tarefa = await pedir({ acao: "criar_tarefa", titulo: "Ligar", quando: "2026-12-11T09:00" });
    expect(tarefa.corpo.data.acao).toMatchObject({ tipo: "tarefa", quando: "2026-12-11T12:00:00.000Z", clientes: [] });
    expect(m.escritas).toEqual([]);
  });

  it("venda não se fecha por aqui: aponta para o card", async () => {
    const { corpo } = await pedir({ acao: "mover_card", cliente: "Jonas", etapa: "venda" });
    expect(corpo.data.acao.tipo).toBe("cliente");
  });

  it("recusa antes de gastar IA: corpo vazio, limite e suporte só leitura", async () => {
    expect((await pedir({}, [])).status).toBe(422);
    m.limite.mockResolvedValue({ allowed: false });
    expect((await pedir({})).status).toBe(429);
    m.suporte.mockResolvedValue(new Response("{}", { status: 403 }));
    expect((await pedir({})).status).toBe(403);
    expect(m.lerPedido).not.toHaveBeenCalled();
  });

  it("IA fora do ar vira aviso, não erro cru", async () => {
    m.lerPedido.mockRejectedValue(new Error("segredo"));
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ falas: [{ de: "pessoa", texto: "oi" }] }) }),
    );
    expect(r.status).toBe(502);
    expect(JSON.stringify(await r.json())).not.toContain("segredo");
  });
});
