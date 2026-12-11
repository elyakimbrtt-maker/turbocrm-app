"use client";

/**
 * TurboCRM: a assistente num balão, em todas as telas. A pessoa escreve o que
 * quer; filtro e tela abrem na hora, e o que muda dado (tarefa, etapa do card)
 * só acontece depois do "Confirmar", pelas rotas de sempre — com as mesmas
 * permissões e o mesmo registro de quem faz pela tela.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { AcaoDaAssistente, ClienteAchado, RespostaDaAssistente } from "@/lib/turbocrm/assistente-acoes";
import { PaperPlaneRight, X } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { RostoDaAssistente } from "./RostoDaAssistente";

interface Fala {
  id: number;
  de: "pessoa" | "assistente";
  texto: string;
  acao?: AcaoDaAssistente | null;
  /** A proposta já foi confirmada ou dispensada: sai da conversa. */
  encerrada?: boolean;
}

const FALAS_ENVIADAS = 7;

export function BalaoDaAssistente() {
  const t = useT();
  const router = useRouter();
  const caminho = usePathname();
  const qc = useQueryClient();
  const { user, activeOrg } = useAuth();
  const [aberto, setAberto] = useState(false);
  const [falas, setFalas] = useState<Fala[]>([]);
  const [texto, setTexto] = useState("");
  const [ocupada, setOcupada] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const proximoId = useRef(1);

  const { data: nomeLido } = useQuery({
    queryKey: ["assistente", activeOrg?.orgId],
    queryFn: async () => (await apiClient.get<{ data: { nome: string | null } }>("/api/v1/assistente")).data.nome,
    staleTime: Infinity,
    retry: false,
  });
  const nome = nomeLido ?? t("Assistente");

  useEffect(() => {
    if (aberto) campo.current?.focus();
  }, [aberto]);
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [falas, ocupada, aberto]);

  function fechar() {
    setAberto(false);
    botao.current?.focus();
  }

  function dizer(de: Fala["de"], conteudo: string, acao?: AcaoDaAssistente | null) {
    const fala: Fala = { id: proximoId.current++, de, texto: conteudo, acao };
    setFalas((antes) => [...antes, fala]);
    return fala;
  }

  function ir(href: string) {
    router.push(href);
    // No celular a conversa cobre a tela inteira: sai da frente para mostrar o resultado.
    if (window.matchMedia("(max-width: 767px)").matches) setAberto(false);
  }

  async function pedir(conteudo: string) {
    const pergunta = conteudo.trim().slice(0, 600);
    if (!pergunta || ocupada) return;
    setTexto("");
    const nova = dizer("pessoa", pergunta);
    setOcupada(true);
    try {
      const historico = [...falas, nova].slice(-FALAS_ENVIADAS);
      while (historico[0]?.de === "assistente") historico.shift();
      const funil = caminho.match(/^\/app\/pipelines\/([0-9a-f-]{36})/)?.[1] ?? null;
      const { data } = await apiClient.post<{ data: RespostaDaAssistente }>("/api/v1/assistente", {
        falas: historico.map((f) => ({ de: f.de, texto: textoParaOHistorico(f) })),
        pipeline_id: funil,
      });
      dizer("assistente", data.resposta, data.acao);
      if (data.acao?.tipo === "filtrar" || data.acao?.tipo === "abrir") ir(data.acao.href);
      if (data.acao?.tipo === "cliente" && data.acao.clientes.length === 1 && data.acao.clientes[0]!.href) {
        ir(data.acao.clientes[0]!.href);
      }
    } catch (erro) {
      dizer("assistente", erro instanceof ApiError ? erro.message : t("Não consegui agora. Tente de novo em instantes."));
    } finally {
      setOcupada(false);
    }
  }

  async function confirmar(fala: Fala, cliente: ClienteAchado | undefined) {
    const acao = fala.acao;
    if (!acao || ocupada) return;
    setOcupada(true);
    try {
      if (acao.tipo === "tarefa") {
        await apiClient.post("/api/v1/tasks", {
          title: acao.titulo,
          due_date: acao.quando,
          contact_id: cliente?.contact_id ?? null,
          lead_id: cliente?.lead_id ?? null,
          assigned_to: user.id,
        });
        void qc.invalidateQueries({ queryKey: ["crm_tasks"] });
        encerrar(fala.id);
        dizer("assistente", t("Tarefa criada. Ela está em Tarefas."));
      } else if (acao.tipo === "mover" && cliente?.lead_id) {
        await apiClient.post(`/api/v1/leads/${cliente.lead_id}/move`, {
          stage_id: acao.etapa.id,
          position_in_stage: acao.posicao,
          expected_updated_at: cliente.updated_at,
        });
        void qc.invalidateQueries({ queryKey: ["board", acao.pipeline_id] });
        encerrar(fala.id);
        dizer("assistente", `${cliente.nome} ${t("agora está em")} ${acao.etapa.nome}.`);
      }
    } catch (erro) {
      dizer("assistente", erro instanceof ApiError ? erro.message : t("Não consegui agora. Tente de novo em instantes."));
    } finally {
      setOcupada(false);
    }
  }

  function encerrar(id: number) {
    setFalas((antes) => antes.map((f) => (f.id === id ? { ...f, encerrada: true } : f)));
  }

  const sugestoes = [t("Meus clientes que querem CG 160"), t("Aprovados deste mês"), t("Onde cadastro uma moto?")];

  return (
    <>
      <button
        ref={botao}
        type="button"
        className={cn("tcrm-balao", caminho.startsWith("/app/inbox") && "tcrm-balao-no-inbox")}
        data-aberto={aberto || undefined}
        data-testid="balao-da-assistente"
        aria-expanded={aberto}
        aria-label={`${t("Falar com")} ${nome}`}
        title={`${t("Falar com")} ${nome}`}
        onClick={() => setAberto((v) => !v)}
      >
        <RostoDaAssistente />
      </button>

      {aberto && (
        <section
          className="tcrm-conversa-assistente"
          role="dialog"
          aria-label={nome}
          onKeyDown={(e) => {
            if (e.key === "Escape") fechar();
          }}
        >
          <header className="flex items-center gap-3 border-b border-border px-4 py-3">
            <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full">
              <RostoDaAssistente />
            </span>
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{nome}</p>
            <Button type="button" variant="ghost" size="icon" aria-label={t("Fechar")} onClick={fechar}>
              <X size={16} aria-hidden />
            </Button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
            {falas.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed">
                  {t("Diga o que você precisa. Eu filtro o Pipeline, abro telas e conversas, crio lembretes e mudo a etapa de um card.")}
                </p>
                <div className="flex flex-col items-start gap-2">
                  {sugestoes.map((s) => (
                    <button key={s} type="button" className="tcrm-sugestao" onClick={() => void pedir(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {falas.filter((f) => !f.encerrada).map((f) => (
              <div key={f.id} className={cn("flex flex-col gap-2", f.de === "pessoa" ? "items-end" : "items-start")}>
                <p
                  className={cn(
                    "max-w-[88%] whitespace-pre-wrap break-words text-sm leading-relaxed",
                    f.de === "pessoa" && "rounded-xl bg-surface-elevated px-3 py-2",
                  )}
                >
                  {f.texto}
                </p>
                {f.acao && (
                  <Proposta
                    acao={f.acao}
                    ocupada={ocupada}
                    aoIr={ir}
                    aoConfirmar={(c) => void confirmar(f, c)}
                    aoDispensar={() => encerrar(f.id)}
                  />
                )}
              </div>
            ))}
            {ocupada && <p className="text-sm text-text-muted">{t("Um instante…")}</p>}
            <div ref={fim} />
          </div>

          <form
            className="flex items-end gap-2 border-t border-border p-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void pedir(texto);
            }}
          >
            <textarea
              ref={campo}
              value={texto}
              rows={1}
              maxLength={600}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void pedir(texto);
                }
              }}
              aria-label={t("O que você precisa?")}
              placeholder={t("O que você precisa?")}
              className="tcrm-campo-assistente"
            />
            <Button type="submit" size="icon" disabled={!texto.trim() || ocupada} aria-label={t("Enviar")}>
              <PaperPlaneRight size={16} aria-hidden />
            </Button>
          </form>
        </section>
      )}
    </>
  );
}

/** O filtro aplicado volta no histórico para "agora só os aprovados" somar ao anterior. */
function textoParaOHistorico(f: Fala): string {
  const filtro = f.acao?.tipo === "filtrar" ? ` [filtro: ${f.acao.resumo.join(", ")}]` : "";
  return `${f.texto}${filtro}`.slice(0, 600);
}

function Proposta({
  acao,
  ocupada,
  aoIr,
  aoConfirmar,
  aoDispensar,
}: {
  acao: AcaoDaAssistente;
  ocupada: boolean;
  aoIr: (href: string) => void;
  aoConfirmar: (cliente: ClienteAchado | undefined) => void;
  aoDispensar: () => void;
}) {
  const t = useT();
  const { user, activeOrg } = useAuth();
  const [escolhido, setEscolhido] = useState<ClienteAchado | null>(null);

  if (acao.tipo === "filtrar") {
    if (acao.resumo.length === 0) return null;
    return <p className="text-xs text-text-muted">{acao.resumo.join(" · ")}</p>;
  }
  if (acao.tipo === "abrir") {
    return (
      <button type="button" className="tcrm-sugestao" onClick={() => aoIr(acao.href)}>
        {acao.rotulo}
      </button>
    );
  }

  const cliente = escolhido ?? (acao.clientes.length === 1 ? acao.clientes[0] : undefined);
  if (acao.tipo === "cliente" || (acao.clientes.length > 1 && !cliente)) {
    return (
      <div className="flex w-full flex-col items-start gap-2">
        {acao.clientes.map((c) => (
          <button
            key={c.lead_id ?? c.contact_id}
            type="button"
            className="tcrm-sugestao"
            onClick={() => (acao.tipo === "cliente" ? c.href && aoIr(c.href) : setEscolhido(c))}
          >
            {c.nome}
            {c.etapa && <span className="text-text-muted"> · {c.etapa}</span>}
          </button>
        ))}
      </div>
    );
  }

  const quando =
    acao.tipo === "tarefa" && acao.quando
      ? new Date(acao.quando).toLocaleString(user.idioma, {
          weekday: "short",
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: activeOrg?.timezone || undefined,
        })
      : t("Sem prazo");

  return (
    <div className="w-full space-y-3 rounded-xl border border-border p-3" data-testid="assistente-proposta">
      <div className="space-y-1 text-sm">
        <p className="font-medium">{acao.tipo === "tarefa" ? acao.titulo : cliente?.nome}</p>
        <p className="text-text-muted">
          {acao.tipo === "tarefa"
            ? [quando, cliente?.nome].filter(Boolean).join(" · ")
            : `${cliente?.etapa ?? ""} → ${acao.etapa.nome}`}
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={ocupada} onClick={() => aoConfirmar(cliente)}>
          {t("Confirmar")}
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={ocupada} onClick={aoDispensar}>
          {t("Cancelar")}
        </Button>
      </div>
    </div>
  );
}
