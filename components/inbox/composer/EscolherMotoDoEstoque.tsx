"use client";
/**
 * TurboCRM: o consultor escolhe uma moto do Estoque e ela sai para o cliente —
 * fotos com o nome, o preço e a descrição de legenda na primeira, como uma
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
import { formatValorDoNegocio } from "@/lib/money";

interface ProdutoDoEstoque {
  id: string;
  nome: string;
  marca: string | null;
  preco_cents: number | null;
  moeda: string | null;
  fotos: string[] | null;
  ativo: boolean;
  controla_estoque: boolean;
  quantidade: number | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  conversationId: string;
}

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
          `/api/v1/products${busca.trim() ? `?busca=${encodeURIComponent(busca.trim())}` : ""}`,
        )
      ).data,
  });
  const disponiveis = (produtos.data ?? []).filter(
    (p) => p.ativo && (!p.controla_estoque || (p.quantidade ?? 0) > 0),
  );

  async function oferecer(p: ProdutoDoEstoque) {
    setEnviando(p.id);
    try {
      const r = await apiClient.post<{ data: { texto: string; fotos: Array<{ storage_path: string; mime: string }> } }>(
        `/api/v1/conversations/${conversationId}/fotos-do-produto`,
        { product_id: p.id },
      );
      const { texto, fotos } = r.data;
      if (fotos.length === 0) {
        await send.mutateAsync({ conversation_id: conversationId, body: texto });
      } else {
        // Em sequência: a ordem das fotos é a ordem do cadastro, e a capa leva o texto.
        for (const [i, f] of fotos.entries()) {
          await send.mutateAsync({
            conversation_id: conversationId,
            type: "image",
            body: i === 0 ? texto : undefined,
            media_storage_path: f.storage_path,
            media_mime: f.mime,
          });
        }
      }
      toast.success(t("Moto enviada ao cliente"));
      onOpenChange(false);
    } catch (err) {
      showApiError(err);
    } finally {
      setEnviando(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Moto do estoque")}</DialogTitle>
          <DialogDescription>{t("Toque na moto para enviar as fotos com a descrição.")}</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          placeholder={t("Buscar moto…")}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          data-testid="estoque-busca"
        />
        <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
          {produtos.isLoading && <li className="p-3 text-sm text-muted-foreground">{t("Carregando…")}</li>}
          {!produtos.isLoading && disponiveis.length === 0 && (
            <li className="p-3 text-sm text-muted-foreground">
              {t("Nenhuma moto disponível. Cadastre em Estoque.")}
            </li>
          )}
          {disponiveis.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={enviando !== null}
                onClick={() => void oferecer(p)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted disabled:opacity-60"
                data-testid={`estoque-moto-${p.id}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{[p.marca, p.nome].filter(Boolean).join(" ")}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t("{n} foto(s)").replace("{n}", String(p.fotos?.length ?? 0))}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-medium tabular-nums">
                  {enviando === p.id
                    ? t("Enviando…")
                    : p.preco_cents != null
                      ? formatValorDoNegocio(p.preco_cents, p.moeda ?? "BRL", { semCentavos: true })
                      : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
