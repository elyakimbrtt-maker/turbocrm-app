/**
 * TurboCRM — os números do relatório (servidor): a prévia do card do Início e a
 * tela Relatórios leem daqui, então os dois nunca divergem.
 *
 * Quem chama já conferiu o papel e passa a empresa da SESSÃO; `pessoa` nulo é a
 * equipe inteira, e só gestor pode pedi-la.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { pessoasPorId, type Pessoa } from "@/lib/turbocrm/feed";

export interface NumerosDoConsultor {
  leads: number;
  aguardando: number;
  conversas: number;
  respostas: number;
  /** Mediana da espera do cliente, em segundos. `null` = ninguém respondeu. */
  espera_seg: number | null;
  aprovados: number;
  negados: number;
  vendas: number;
  valor_cents: number;
  perdidos: number;
}

export interface DiaDoRelatorio {
  dia: string;
  leads: number;
  vendas: number;
  conversas: number;
  espera_seg: number | null;
}

export interface Relatorio {
  resumo: NumerosDoConsultor;
  consultores: Array<NumerosDoConsultor & { user_id: string }>;
  dias: DiaDoRelatorio[];
  /** Respostas em até 5 min, 30 min, 1 h, 4 h e mais de 4 h. */
  faixas: number[];
  horas: Array<{ hora: number; mensagens: number }>;
  etapas: Array<{ nome: string; n: number }>;
}

export type ConsultorDoRelatorio = NumerosDoConsultor & { user_id: string; pessoa: Pessoa };

export interface RespostaDoRelatorio {
  mes: string;
  mes_anterior: string;
  ate_o_dia: number;
  eh_mes_atual: boolean;
  /** Gestor vê a equipe e escolhe a pessoa; consultor vê só o próprio. */
  ve_equipe: boolean;
  atual: Relatorio;
  anterior: Relatorio;
  /** A equipe toda, mesmo com uma pessoa escolhida. Vazio para o consultor. */
  equipe: ConsultorDoRelatorio[];
}

export interface PreviaDoRelatorio {
  ve_equipe: boolean;
  total: NumerosDaPrevia;
  equipe: Array<NumerosDaPrevia & { user_id: string; nome: string }>;
}
export interface NumerosDaPrevia {
  leads_hoje: number;
  aguardando: number;
  aprovados: number;
  negados: number;
  vendas: number;
}

export async function relatorio(
  orgId: string,
  pessoa: string | null,
  janela: { de: Date; ate: Date },
  fuso: string,
): Promise<Relatorio | null> {
  const { data, error } = await createAdminClient().rpc("fn_turbocrm_relatorio", {
    p_org: orgId,
    p_user: pessoa,
    p_de: janela.de.toISOString(),
    p_ate: janela.ate.toISOString(),
    p_tz: fuso,
  });
  return error || !data ? null : (data as Relatorio);
}

export async function comPessoas(
  linhas: Relatorio["consultores"],
): Promise<ConsultorDoRelatorio[]> {
  const pessoas = await pessoasPorId(linhas.map((l) => l.user_id));
  return linhas
    .map((l) => ({
      ...l,
      pessoa: pessoas.get(l.user_id) ?? {
        user_id: l.user_id,
        nome: "Alguém da equipe",
        avatar_url: null,
      },
    }))
    .sort((a, b) => b.vendas - a.vendas || b.conversas - a.conversas || b.leads - a.leads);
}
