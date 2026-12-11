/** O que a rota da assistente devolve para o balão executar ou pedir confirmação. */
export interface ClienteAchado {
  contact_id: string;
  nome: string;
  lead_id?: string | null;
  /** A etapa em que o card está agora. */
  etapa?: string;
  updated_at?: string;
  href?: string;
}

export type AcaoDaAssistente =
  | { tipo: "filtrar"; href: string; resumo: string[] }
  | { tipo: "abrir"; href: string; rotulo: string }
  | { tipo: "cliente"; clientes: ClienteAchado[] }
  | { tipo: "tarefa"; titulo: string; quando: string | null; clientes: ClienteAchado[] }
  | { tipo: "mover"; pipeline_id: string; etapa: { id: string; nome: string }; posicao: number; clientes: ClienteAchado[] };

export interface RespostaDaAssistente {
  resposta: string;
  acao: AcaoDaAssistente | null;
}
