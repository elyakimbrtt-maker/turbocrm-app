"use client";
/**
 * TurboCRM: o consultor escolhe uma moto do Catálogo e ela sai para o cliente —
 * fotos com nome, preço, ficha e descrição de legenda na primeira, como uma
 * pessoa apresentaria no WhatsApp. Cada foto vai pelo envio normal da conversa.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import { useSendMessage } from "@/hooks/inbox/useSendMessage";
import { apiClient } from "@/lib/api/client";
import type { Especificacao } from "@/lib/catalogo/especificacoes";
import { formatValorDoNegocio } from "@/lib/money";
import { ImageSquare } from "@/lib/ui/icons";

interface ProdutoDoEstoque {
  id: string;
  nome: string;
  marca: string | null;
  preco_cents: number | null;
  moeda: string | null;
  fotos: string[] | null;
  capa_url?: string | null;
  especificacoes?: Especificacao[];
  ativo: boolean;
  controla_estoque: boolean;
  quantidade: number | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  conversationId: string;
}

// A rota responde 200 com a mensagem gravada mesmo quando o WhatsApp a recusou.
const falhou = (r: { data: { status: string } }) => r.data.status === "failed";

export function EscolherMotoDoEstoque({ open, onOpenChange, conversationId }: Props) {
  const t = useT();
  const send = useSendMessage();
  const [busca, setBusca] = useState("");
  const [enviando, setEnviando] = useState<string | null>(null);

  const produtos = useQuery({
    queryKey: ["estoque-na-conversa", busca],
    enabled: open,
    queryFn: async () =>
      (
        await apiClient.get<{ data: ProdutoDoEstoque[] }>(
          `/api/v1/products?capas=1${busca.trim() ? `&busca=${encodeURIComponent(busca.trim())}` : ""}`,
        )
      ).data,
  });
  const disponiveis = (produtos.data ?? []).filter(
    (p) => p.ativo && (!p.controla_estoque || (p.quantidade ?? 0) > 0),
  );

  async function oferecer(p: ProdutoDoEstoque) {
    setEnviando(p.id);
    let recusada = false;
    try {
      const r = await apiClient.post<{ data: { texto: string; fotos: Array<{ storage_path: string; mime: string }> } }>(
        `/api/v1/conversations/${conversationId}/fotos-do-produto`,
        { product_id: p.id },
      );
      const { texto, fotos } = r.data;
      if (fotos.length === 0) {
        recusada = falhou(await send.mutateAsync({ conversation_id: conversationId, body: texto }));
      } else {
        // Em sequência: a ordem das fotos é a ordem do cadastro, e a capa leva o texto.
        for (const [i, f] of fotos.entries()) {
          recusada ||= falhou(
            await send.mutateAsync({
              conversation_id: conversationId,
              type: "image",
              body: i === 0 ? texto : undefined,
              media_storage_path: f.storage_path,
              media_mime: f.mime,
            }),
          );
        }
      }
      if (recusada) toast.error(t("A moto não chegou ao cliente. Confira a conexão do WhatsApp."));
      else toast.success(t("Moto enviada ao cliente"));
      onOpenChange(false);
    } catch (err) {
      showApiError(err);
    } finally {
      setEnviando(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("Catálogo")}</DialogTitle>
          <DialogDescription>{t("Um toque envia as fotos, o preço e a ficha completa ao cliente.")}</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          placeholder={t("Buscar moto…")}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          data-testid="estoque-busca"
        />
        {!produtos.isPending && disponiveis.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("Nenhuma moto disponível. Cadastre em Catálogo.")}
          </p>
        ) : null}
        <ul className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
          {produtos.isPending &&
            [0, 1, 2].map((i) => <li key={i} className="aspect-[3/4] rounded-lg bg-surface-elevated" aria-hidden />)}
          {disponiveis.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={enviando !== null}
                onClick={() => void oferecer(p)}
                className="w-full overflow-hidden rounded-lg border border-border text-left transition-colors hover:border-border-strong disabled:opacity-60"
                data-testid={`estoque-moto-${p.id}`}
              >
                {p.capa_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.capa_url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <span className="flex aspect-[4/3] w-full items-center justify-center bg-surface-elevated text-text-subtle">
                    <ImageSquare size={24} aria-hidden />
                  </span>
                )}
                <span className="block p-2.5">
                  <span className="block truncate text-sm font-medium">{[p.marca, p.nome].filter(Boolean).join(" ")}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {(p.especificacoes ?? []).slice(0, 3).map((e) => e.valor).join(" · ") ||
                      t("{n} foto(s)").replace("{n}", String(p.fotos?.length ?? 0))}
                  </span>
                  <span className="mt-1 block text-sm font-semibold tabular-nums">
                    {enviando === p.id
                      ? t("Enviando…")
                      : p.preco_cents != null
                        ? formatValorDoNegocio(p.preco_cents, p.moeda ?? "BRL", { semCentavos: true })
                        : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
