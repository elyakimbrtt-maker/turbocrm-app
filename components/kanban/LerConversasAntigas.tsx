"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

interface Lote {
  data: { lidas: number; preenchidos: number; cursor: string | null };
}

/**
 * TurboCRM: as mensagens novas já preenchem moto, CPF e nascimento sozinhas; isto
 * faz o mesmo com o histórico, um lote por vez. Fica no menu de moto do quadro
 * (só gestor) porque é ali que se nota que falta a moto dos clientes antigos.
 */
export function LerConversasAntigas() {
  const t = useT();
  const qc = useQueryClient();
  const [lidas, setLidas] = useState<number | null>(null);

  async function ler() {
    let total = 0;
    let preenchidos = 0;
    let cursor: string | null = null;
    setLidas(0);
    try {
      do {
        const r: Lote = await apiClient.post("/api/v1/contacts/ler-conversas", { cursor });
        total += r.data.lidas;
        preenchidos += r.data.preenchidos;
        cursor = r.data.cursor;
        setLidas(total);
      } while (cursor);
      toast.success(
        t("{m} mensagens lidas, {c} clientes preenchidos.")
          .replace("{m}", String(total))
          .replace("{c}", String(preenchidos)),
      );
    } catch (err) {
      showApiError(err);
    } finally {
      setLidas(null);
      void qc.invalidateQueries({ queryKey: ["board"] });
    }
  }

  return (
    <DropdownMenuItem
      disabled={lidas !== null}
      onSelect={(e) => {
        e.preventDefault();
        void ler();
      }}
      className="text-xs text-text-muted"
      data-testid="ler-conversas-antigas"
    >
      {lidas === null ? t("Ler conversas antigas") : t("Lendo… {n} mensagens").replace("{n}", String(lidas))}
    </DropdownMenuItem>
  );
}
