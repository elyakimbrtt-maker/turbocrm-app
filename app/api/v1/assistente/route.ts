/**
 * TurboCRM: a assistente do balão flutuante.
 *
 * GET  — o nome dela (o do agente de IA padrão da empresa).
 * POST — lê o pedido e devolve a ação pronta para a tela. Só LÊ o CRM: tarefa e
 *        mudança de etapa voltam como proposta, e quem grava são as rotas de
 *        sempre, depois do "Confirmar". Clientes são procurados com a sessão de
 *        quem pediu (RLS), então ninguém acha aqui o que não veria na tela.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { listContactsHandler } from "@/app/api/v1/contacts/_handler";
import { instanteDe, partesNoFuso } from "@/lib/agenda/fuso";
import { llmEdgeConfigFromEnv } from "@/lib/agent-engine/edge/llm/credentials";
import { LlmBudgetExceededError } from "@/lib/agent-engine/edge/llm/run-model-call";
import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { getSkillsPool } from "@/lib/ai/skills/db";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { env } from "@/lib/env";
import { traduzir } from "@/lib/i18n/dicionario";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { filtersToParams, type LeadFilters } from "@/lib/kanban/filters";
import { logger } from "@/lib/logger";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { casarPorNome, lerPedido, motosQueCasam, type PedidoLido } from "@/lib/turbocrm/assistente";
import type { AcaoDaAssistente, ClienteAchado } from "@/lib/turbocrm/assistente-acoes";
import { fusoDaEmpresa } from "@/lib/turbocrm/painel";

export const dynamic = "force-dynamic";

const PEDIDOS_POR_HORA = 60;
const MAXIMO_DE_CLIENTES = 5;

const corpoSchema = z
  .object({
    falas: z
      .array(z.object({ de: z.enum(["pessoa", "assistente"]), texto: z.string().trim().min(1).max(600) }))
      .min(1)
      .max(8)
      .refine((f) => f.at(-1)?.de === "pessoa"),
    pipeline_id: z.string().uuid().nullish(),
  })
  .strict();

async function nomeDaAssistente(orgId: string): Promise<string | null> {
  // Admin client: a equipe de atendimento não lê `ai_agents` pela RLS. Só o nome sai.
  const { data } = await createAdminClient()
    .from("ai_agents")
    .select("name")
    .eq("organization_id", orgId)
    .eq("is_default", true)
    .is("archived_at", null)
    .limit(1)
    .maybeSingle();
  return (data as { name?: string | null } | null)?.name?.trim() || null;
}

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  return ok({ nome: await nomeDaAssistente(authz.org.orgId) }, { requestId });
}

export async function POST(req: NextRequest): Promise<Response> {
  // Gasta o crédito de IA da empresa: o suporte em modo leitura não dispara.
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  const { org, user } = authz;
  const t = (texto: string) => traduzir(texto, user.idioma);

  const corpo = corpoSchema.safeParse(await req.json().catch(() => null));
  if (!corpo.success) return fail("validation_failed", t("Campos inválidos."), 422, { requestId });

  const balde = await checkRateLimit(`assistente:${org.orgId}:${user.id}`, PEDIDOS_POR_HORA, 3600);
  if (!balde.allowed) {
    return fail("rate_limited", t("Foram muitos pedidos em pouco tempo. Tente de novo em alguns minutos."), 429, { requestId });
  }

  const supabase = await createClient();
  const funil = await lerFunil(supabase, org.orgId, corpo.data.pipeline_id ?? null);
  const telas = destinosDaInterface(
    org.interface_settings,
    user.is_platform_admin && !user.support,
    org.role,
    org.modulos_ligados ?? [],
    org.capacidades_ligadas ?? [],
  );
  const fuso = fusoDaEmpresa(org.timezone);

  let pedido: PedidoLido | null;
  try {
    pedido = await lerPedido({
      falas: corpo.data.falas,
      contexto: {
        nome: (await nomeDaAssistente(org.orgId)) ?? t("Assistente"),
        idioma: user.idioma,
        agora: agoraPorExtenso(fuso, user.idioma),
        etapas: funil?.etapas.map((e) => e.name) ?? [],
        telas,
      },
      pool: getSkillsPool(),
      cfg: llmEdgeConfigFromEnv(env),
      tenantId: org.orgId,
      signal: AbortSignal.timeout(25_000),
    });
  } catch (erro) {
    if (erro instanceof LlmBudgetExceededError) {
      return fail("upstream_unavailable", t("O limite de uso de IA deste mês acabou. Fale com quem administra o CRM."), 503, { requestId });
    }
    logger.warn("[assistente] a IA não respondeu", { requestId, erro: erro instanceof Error ? erro.name : "desconhecido" });
    pedido = null;
  }
  if (!pedido) {
    return fail("upstream_unavailable", t("Não consegui agora. Tente de novo em instantes."), 502, { requestId });
  }

  const responder = (resposta: string, acao: AcaoDaAssistente | null = null) =>
    ok({ resposta: resposta.trim() || t("Pronto."), acao }, { requestId });

  if (pedido.acao === "abrir_tela") {
    const tela = telas.find((d) => d.href === pedido.tela);
    return tela
      ? responder(pedido.resposta, { tipo: "abrir", href: tela.href, rotulo: t(tela.label) })
      : responder(t("Não achei essa tela, ou o seu acesso não chega nela."));
  }

  if (pedido.acao === "filtrar") {
    if (!funil) return responder(t("Ainda não há um Pipeline para filtrar."));
    return filtrar(pedido, funil.id);
  }

  if (pedido.acao === "abrir_cliente" || pedido.acao === "mover_card" || pedido.acao === "criar_tarefa") {
    const termo = pedido.cliente?.trim() ?? "";
    if (!termo && pedido.acao !== "criar_tarefa") return responder(t("De qual cliente? Diga o nome ou o telefone."));
    const contatos = termo
      ? (
          await listContactsHandler(
            supabase,
            { organization_id: org.orgId, actor: { type: "user", id: user.id, role: org.role }, requestId },
            { search: termo, limit: 30 },
          )
        ).contacts.map((c) => ({ id: c.id, nome: rotuloDoContato(c, t) }))
      : [];
    if (termo && contatos.length === 0) return responder(`${t("Não achei este cliente:")} ${termo}.`);

    if (pedido.acao === "abrir_cliente") {
      const { data } = await supabase
        .from("conversations")
        .select("id, contact_id, last_message_at")
        .eq("organization_id", org.orgId)
        .in("contact_id", contatos.map((c) => c.id))
        .order("last_message_at", { ascending: false, nullsFirst: false });
      const conversas = (data ?? []) as Array<{ id: string; contact_id: string }>;
      const clientes = contatos.slice(0, MAXIMO_DE_CLIENTES).map((c): ClienteAchado => {
        const conversa = conversas.find((v) => v.contact_id === c.id);
        return { contact_id: c.id, nome: c.nome, href: conversa ? `/app/inbox/${conversa.id}` : `/app/contacts/${c.id}` };
      });
      return responder(clientes.length > 1 ? t("Achei mais de um. Qual deles?") : pedido.resposta, { tipo: "cliente", clientes });
    }

    let leads: LinhaDoLead[] = [];
    if (contatos.length > 0) {
      const { data } = await supabase
        .from("crm_leads")
        .select("id, contact_id, pipeline_id, stage_id, updated_at")
        .eq("organization_id", org.orgId)
        .eq("status", "open")
        .in("contact_id", contatos.map((c) => c.id));
      leads = (data ?? []) as LinhaDoLead[];
    }

    if (pedido.acao === "criar_tarefa") {
      const titulo = pedido.titulo?.trim();
      if (!titulo) return responder(t("O que é para lembrar?"));
      const clientes = contatos
        .slice(0, MAXIMO_DE_CLIENTES)
        .map((c): ClienteAchado => ({ contact_id: c.id, nome: c.nome, lead_id: leads.find((l) => l.contact_id === c.id)?.id ?? null }));
      return responder(clientes.length > 1 ? t("Achei mais de um. Qual deles?") : t("Confira e confirme:"), {
        tipo: "tarefa",
        titulo: titulo.slice(0, 255),
        quando: instanteDoPedido(pedido.quando, fuso),
        clientes,
      });
    }

    const etapa = funil && pedido.etapa ? casarPorNome(funil.etapas, (e) => e.name, pedido.etapa)[0] : undefined;
    if (!funil || !etapa) {
      return responder(`${t("Para qual etapa?")} ${funil?.etapas.map((e) => e.name).join(", ") ?? ""}`);
    }
    const noFunil = leads.filter((l) => l.pipeline_id === funil.id);
    if (noFunil.length === 0) return responder(t("Este cliente não tem card aberto no Pipeline, ou o card é de outra pessoa."));
    const clientes = noFunil.slice(0, MAXIMO_DE_CLIENTES).map(
      (l): ClienteAchado => ({
        contact_id: l.contact_id,
        lead_id: l.id,
        nome: contatos.find((c) => c.id === l.contact_id)?.nome ?? termo,
        etapa: funil.etapas.find((e) => e.id === l.stage_id)?.name,
        updated_at: l.updated_at,
        href: `/app/pipelines/${funil.id}?lead=${l.id}`,
      }),
    );
    // Venda pede o valor e perda pede o motivo: isso se preenche no card.
    if (etapa.is_won || etapa.is_lost) {
      return responder(t("Venda e perda se fecham no próprio card, com o valor ou o motivo. Abra por aqui:"), { tipo: "cliente", clientes });
    }
    if (clientes.length === 1 && clientes[0]!.etapa === etapa.name) {
      return responder(`${clientes[0]!.nome} ${t("já está em")} ${etapa.name}.`);
    }
    const { data: topo } = await supabase
      .from("crm_leads")
      .select("position_in_stage")
      .eq("organization_id", org.orgId)
      .eq("stage_id", etapa.id)
      .order("position_in_stage", { ascending: true })
      .limit(1)
      .maybeSingle();
    return responder(clientes.length > 1 ? t("Achei mais de um. Qual deles?") : t("Confira e confirme:"), {
      tipo: "mover",
      pipeline_id: funil.id,
      etapa: { id: etapa.id, nome: etapa.name },
      posicao: Number((topo as { position_in_stage?: number } | null)?.position_in_stage ?? 2000) - 1000,
      clientes,
    });
  }

  return responder(pedido.resposta);

  async function filtrar(p: PedidoLido, pipelineId: string): Promise<Response> {
    const filtros: LeadFilters = {};
    const resumo: string[] = [];

    const quem = p.responsavel?.trim();
    if (quem === "eu") {
      filtros.owner = user.id;
      resumo.push(t("Meus"));
    } else if (quem === "sem_responsavel") {
      filtros.owner = "unassigned";
      resumo.push(t("Sem responsável"));
    } else if (quem) {
      const achados = casarPorNome(await equipe(org.orgId), (m) => m.nome, quem);
      if (achados.length !== 1) {
        return responder(achados.length === 0 ? `${t("Não achei na equipe:")} ${quem}.` : `${t("Há mais de uma pessoa com este nome:")} ${achados.map((m) => m.nome).join(", ")}.`);
      }
      filtros.owner = achados[0]!.id;
      resumo.push(achados[0]!.nome ?? quem);
    }

    const motos = (p.motos ?? []).map((m) => m.trim()).filter(Boolean);
    if (motos.length > 0) {
      // shortcut: lê até 5 páginas de 1000 cards; acima disso, uma função no banco.
      const anotadas: unknown[] = [];
      for (let pagina = 0; pagina < 5; pagina++) {
        const { data, error } = await supabase
          .from("crm_leads")
          .select("id, contacts!inner(moto:custom_fields->>moto_interesse)")
          .eq("organization_id", org.orgId)
          .eq("pipeline_id", pipelineId)
          .not("contacts.custom_fields->>moto_interesse", "is", null)
          .order("id")
          .range(pagina * 1000, pagina * 1000 + 999);
        if (error) {
          logger.warn("[assistente] não li as motos dos cards", { requestId, erro: error.message });
          return fail("internal_error", t("Não consegui agora. Tente de novo em instantes."), 500, { requestId });
        }
        const linhas = (data ?? []) as unknown as Array<{ contacts: { moto: string | null } }>;
        anotadas.push(...linhas.map((l) => l.contacts.moto));
        if (linhas.length < 1000) break;
      }
      const casadas = motosQueCasam(motos, anotadas);
      if (casadas.length === 0) return responder(`${t("Nenhum cliente do Pipeline tem esta moto anotada:")} ${motos.join(", ")}.`);
      filtros.motos = casadas;
      resumo.push(...motos);
    }

    if (p.credito) {
      filtros.credito = p.credito;
      resumo.push(p.credito === "aprovado" ? t("Crédito aprovado") : t("Negativado"));
    }
    if (p.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.mes)) {
      filtros.mes = p.mes;
      resumo.push(p.mes.split("-").reverse().join("/"));
    }
    const situacao = { abertos: "open", ganhos: "won", perdidos: "lost", todos: "all" } as const;
    if (p.situacao) {
      filtros.status = situacao[p.situacao];
      if (p.situacao !== "todos") resumo.push(p.situacao === "abertos" ? t("Abertos") : p.situacao === "ganhos" ? t("Ganhos") : t("Perdidos"));
    }
    if (p.atrasados) {
      filtros.overdueOnly = true;
      resumo.push(t("Atrasados"));
    }
    if (p.busca?.trim()) {
      filtros.search = p.busca.trim().slice(0, 80);
      resumo.push(filtros.search);
    }
    const qs = filtersToParams(filtros);
    return responder(p.resposta, { tipo: "filtrar", href: `/app/pipelines/${pipelineId}${qs ? `?${qs}` : ""}`, resumo });
  }
}

interface LinhaDoLead {
  id: string;
  contact_id: string;
  pipeline_id: string;
  stage_id: string;
  updated_at: string;
}

interface EtapaDoFunil {
  id: string;
  name: string;
  is_won: boolean;
  is_lost: boolean;
}

async function lerFunil(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  pedido: string | null,
): Promise<{ id: string; etapas: EtapaDoFunil[] } | null> {
  const { data } = await supabase
    .from("crm_pipelines")
    .select("id, is_default")
    .eq("organization_id", orgId)
    .eq("is_archived", false)
    .order("position");
  const funis = (data ?? []) as Array<{ id: string; is_default: boolean }>;
  const funil = funis.find((f) => f.id === pedido) ?? funis.find((f) => f.is_default) ?? funis[0];
  if (!funil) return null;
  const { data: etapas } = await supabase
    .from("crm_stages")
    .select("id, name, is_won, is_lost")
    .eq("organization_id", orgId)
    .eq("pipeline_id", funil.id)
    .eq("is_archived", false)
    .order("position");
  return { id: funil.id, etapas: (etapas ?? []) as EtapaDoFunil[] };
}

/** Admin client filtrado pela empresa da sessão: a RLS só mostra ao atendente o próprio vínculo. */
async function equipe(orgId: string): Promise<Array<{ id: string; nome: string | null }>> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("user_organizations")
    .select("user_id")
    .eq("organization_id", orgId)
    .is("revoked_at", null)
    .neq("role", "viewer");
  return Promise.all(
    ((data ?? []) as Array<{ user_id: string }>).map(async ({ user_id }) => {
      const { data: r } = await admin.auth.admin.getUserById(user_id);
      return { id: user_id, nome: (r?.user?.user_metadata?.full_name as string | undefined) ?? null };
    }),
  );
}

function agoraPorExtenso(fuso: string, idioma: string): string {
  const agora = new Date();
  const p = partesNoFuso(agora, fuso);
  const dois = (n: number) => String(n).padStart(2, "0");
  const dia = agora.toLocaleDateString(idioma, { weekday: "long", timeZone: fuso });
  return `${dia}, ${p.ano}-${dois(p.mes)}-${dois(p.dia)} ${dois(p.hora)}:${dois(p.minuto)}`;
}

function instanteDoPedido(quando: string | null, fuso: string): string | null {
  const m = quando?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return null;
  const [ano, mes, dia, hora, minuto] = [m[1], m[2], m[3], m[4] ?? "9", m[5] ?? "0"].map(Number) as [number, number, number, number, number];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hora > 23 || minuto > 59) return null;
  return instanteDe({ ano, mes, dia, hora, minuto }, fuso).toISOString();
}
