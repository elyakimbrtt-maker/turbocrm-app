/**
 * TurboCRM: a assistente do balão. A pessoa pede em palavras ("meus clientes
 * que querem CG 160") e o modelo devolve UMA ação com nomes, nunca ids: quem
 * acha o cliente, a etapa e o responsável é o servidor, com a sessão de quem
 * pediu. Por isso nada do banco sobre clientes vai ao provedor — só o que a
 * pessoa digitou, os nomes das etapas e as telas que ela já vê no menu.
 *
 * Nenhuma ação escreve aqui: criar tarefa e mover card voltam como proposta, e
 * a tela chama as rotas de sempre depois do "Confirmar".
 */
import type pg from "pg";
import { z } from "zod";

import { runModelCall, tool, type LlmEdgeConfig, type ModelMessage } from "@/lib/agent-engine/edge/llm/run-model-call";
import { logger } from "@/lib/logger";
import { lerModelos, separarModelos } from "@/lib/turbocrm/modelo-de-interesse";

const respostaShape = {
  acao: z.enum(["filtrar", "abrir_tela", "abrir_cliente", "criar_tarefa", "mover_card", "responder"]),
  resposta: z.string().describe("Uma frase curta e simples para a pessoa, no idioma dela."),
  responsavel: z
    .string()
    .nullable()
    .describe('filtrar: "eu" para meus/minha carteira, "sem_responsavel", o nome de um colega, ou null para todos.'),
  motos: z.array(z.string()).nullable().describe("filtrar: modelos de moto citados, ex.: CG 160, Biz."),
  credito: z.enum(["aprovado", "negativado"]).nullable(),
  mes: z.string().nullable().describe("filtrar: AAAA-MM."),
  situacao: z.enum(["abertos", "ganhos", "perdidos", "todos"]).nullable(),
  atrasados: z.boolean().nullable().describe("filtrar: true só se pediu negócio com previsão de fechamento vencida."),
  busca: z.string().nullable().describe("filtrar: um nome ou telefone para procurar no quadro."),
  tela: z.string().nullable().describe("abrir_tela: o endereço exato de uma das telas listadas."),
  cliente: z.string().nullable().describe("abrir_cliente, criar_tarefa, mover_card: nome ou telefone do cliente, como foi dito. null quando não é cliente (banco, contador, equipe)."),
  titulo: z.string().nullable().describe("criar_tarefa: o que fazer ou o assunto do lembrete, sempre preenchido. Ex.: Reunião com a equipe."),
  quando: z.string().nullable().describe("criar_tarefa: AAAA-MM-DDTHH:MM no relógio da loja. Sem hora dita, 09:00. Sem data, null."),
  etapa: z.string().nullable().describe("mover_card: o nome exato de uma das etapas listadas."),
};
const respostaSchema = z.object(respostaShape);
export type PedidoLido = z.infer<typeof respostaSchema>;

export interface FalaDaConversa {
  de: "pessoa" | "assistente";
  texto: string;
}

export interface ContextoDoPedido {
  nome: string;
  idioma: string;
  /** "quinta-feira, 2026-12-10 14:30", no fuso da loja. */
  agora: string;
  etapas: readonly string[];
  telas: ReadonlyArray<{ href: string; label: string; description: string }>;
}

export function instrucoes(c: ContextoDoPedido): string {
  return [
    `Você é ${c.nome}, a assistente interna de um CRM de loja de motos. Quem fala com você é a equipe da loja, nunca um cliente.`,
    "Entenda o pedido e chame a ferramenta agir UMA vez, sempre. Preencha só os campos da ação escolhida; os outros ficam null.",
    "",
    "Ações:",
    "- filtrar: mostrar no Pipeline só os clientes pedidos (responsável, moto, crédito, mês, situação, atrasados, nome). Não existe filtro por etapa: cada etapa já é uma coluna. Se a pessoa está refinando um filtro anterior da conversa, repita os critérios que continuam valendo.",
    "- abrir_tela: a pessoa quer ir a uma tela ou pergunta onde ou como fazer algo. Escolha a tela mais próxima e diga na resposta o que fazer lá.",
    "- abrir_cliente: abrir a conversa de um cliente.",
    "- criar_tarefa: tarefa ou lembrete para quem pediu.",
    "- mover_card: passar o card de UM cliente para outra etapa.",
    "- responder: conversa, dúvida que nenhuma tela resolve, falta de informação (pergunte o que falta) ou pedido que você não faz.",
    "",
    "Você não manda mensagem a cliente, não apaga nada, não troca responsável, não altera vários cards de uma vez e não vê números nem dados de clientes. Se pedirem isso, use responder e diga com franqueza; se houver uma tela para fazer à mão, use abrir_tela.",
    'Para passar clientes de um consultor a outro, use abrir_tela com o Pipeline e explique: filtrar pelo responsável atual, "Selecionar todos", "Responsável…" na barra de baixo. Só gerente e administrador.',
    "Nunca diga que já fez algo: tarefa e mudança de etapa só acontecem depois que a pessoa confirma na tela. Nunca invente cliente, etapa ou tela.",
    `Escreva a resposta no idioma ${c.idioma}, em até duas frases, sem emoji.`,
    "",
    `Agora: ${c.agora}.`,
    `Etapas do Pipeline: ${c.etapas.join(" | ") || "nenhuma"}.`,
    "Telas:",
    ...c.telas.map((t) => `${t.href} — ${t.label}: ${t.description}`),
  ].join("\n");
}

export async function lerPedido(input: {
  falas: readonly FalaDaConversa[];
  contexto: ContextoDoPedido;
  pool: pg.Pool;
  cfg: LlmEdgeConfig;
  tenantId: string;
  signal?: AbortSignal;
}): Promise<PedidoLido | null> {
  const messages: ModelMessage[] = input.falas.map((f) => ({
    role: f.de === "pessoa" ? "user" : "assistant",
    content: f.texto,
  }));
  // Às vezes o modelo devolve a chamada ilegível; a segunda leitura costuma vir certa.
  for (let tentativa = 1; tentativa <= 2; tentativa += 1) {
    const { result } = await runModelCall(input.pool, input.cfg, {
      tenantId: input.tenantId,
      purpose: "crm_assistant",
      system: instrucoes(input.contexto),
      messages,
      tools: { agir: tool({ inputSchema: respostaSchema, execute: async (args) => args }) },
      ...(input.signal ? { abortSignal: input.signal } : {}),
    });
    const chamada = result.toolCalls?.find((c) => c.toolName === "agir");
    const lido = lerChamada(chamada?.input);
    if (lido) return lido;
    // Alguns modelos respondem em texto quando não há o que fazer: a resposta vale.
    const texto = result.text?.trim();
    if (texto) return { ...VAZIO, resposta: texto };
    logger.warn("[assistente] chamada ilegível", { tentativa, chamou: Boolean(chamada), formato: typeof chamada?.input });
  }
  return null;
}

/**
 * Só a ação é obrigatória. Campo auxiliar ausente ou fora do formato vale como
 * não dito: o servidor já pergunta o que falta, e nada é feito sem confirmar.
 */
function lerChamada(entrada: unknown): PedidoLido | null {
  const lido = respostaSchema.safeParse(entrada);
  if (lido.success) return lido.data;
  const acao = respostaShape.acao.safeParse((entrada as { acao?: unknown } | null | undefined)?.acao);
  if (!acao.success) return null;
  const ruins = new Set(lido.error.issues.map((i) => String(i.path[0])));
  // Só os nomes dos campos: o valor é o que a pessoa digitou.
  logger.warn("[assistente] campos fora do formato", { acao: acao.data, campos: [...ruins] });
  const bons = Object.entries(entrada as object).filter(([campo]) => campo in VAZIO && !ruins.has(campo));
  const pedido: PedidoLido = { ...VAZIO, ...Object.fromEntries(bons), acao: acao.data };
  return pedido.acao === "responder" && !pedido.resposta ? null : pedido;
}

const VAZIO: PedidoLido = {
  acao: "responder", resposta: "", responsavel: null, motos: null, credito: null, mes: null, situacao: null,
  atrasados: null, busca: null, tela: null, cliente: null, titulo: null, quando: null, etapa: null,
};

export function chaveDeNome(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Os itens cujo nome é o pedido; sem igual, os que o contêm em palavras inteiras. */
export function casarPorNome<T>(itens: readonly T[], nomeDe: (item: T) => string | null, pedido: string): T[] {
  const alvo = chaveDeNome(pedido);
  if (!alvo) return [];
  const iguais = itens.filter((i) => chaveDeNome(nomeDe(i) ?? "") === alvo);
  if (iguais.length > 0) return iguais;
  return itens.filter((i) => ` ${chaveDeNome(nomeDe(i) ?? "")} `.includes(` ${alvo} `));
}

/**
 * Os valores de moto que existem nos cards e respondem ao pedido. O filtro do
 * quadro compara o texto exato, e "CG 160" tem de trazer também a Titan e a Fan.
 */
export function motosQueCasam(pedidas: readonly string[], existentes: readonly unknown[]): string[] {
  const valores = [...new Set(existentes.flatMap(separarModelos))];
  const modelos = pedidas.flatMap((p) => {
    const lidos = lerModelos(p);
    return lidos.length > 0 ? lidos : [p];
  });
  const alvos = modelos.map(chaveDeNome).filter(Boolean);
  return valores.filter((valor) => {
    const nomes = [valor, ...lerModelos(valor)].map((n) => ` ${chaveDeNome(n)} `);
    return alvos.some((alvo) => nomes.some((n) => n.includes(` ${alvo} `)));
  });
}
