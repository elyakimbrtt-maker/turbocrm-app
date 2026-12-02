"use client";
/**
 * TurboCRM: "Marcar como ganho" pede o valor da venda quando o card ainda não
 * tem. Sem ele, o fechamento do mês sai com a quantidade de motos e nenhum
 * valor (novembro/2026: 5 vendas, 0 com valor). O arrasto para "Ganho" pede o
 * mesmo campo pela régua do funil (`won_value_required`).
 */
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMoedaDaOrgAtiva } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { exemploDoCampoDeMoeda, lerCampoDeMoeda } from "@/lib/leads/campo-de-moeda";
import { MOEDA_PADRAO } from "@/lib/money";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmar: (valueCents: number) => void;
  isPending?: boolean;
}

export function ValorDaVendaDialog({ open, onOpenChange, onConfirmar, isPending = false }: Props) {
  const t = useT();
  const moeda = useMoedaDaOrgAtiva() ?? MOEDA_PADRAO;
  const [texto, setTexto] = useState("");
  useEffect(() => {
    if (open) setTexto("");
  }, [open]);

  const centavos = lerCampoDeMoeda(texto, moeda);
  const valido = centavos !== null && centavos > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("Valor da venda")}</DialogTitle>
          <DialogDescription>
            {t("Informe por quanto a moto foi vendida para registrar a venda.")}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valido && !isPending) onConfirmar(centavos);
          }}
          className="space-y-3"
        >
          <div className="space-y-1.5">
            <Label htmlFor="valor-da-venda">{t("Valor da venda")} *</Label>
            <Input
              id="valor-da-venda"
              autoFocus
              inputMode="decimal"
              placeholder={exemploDoCampoDeMoeda(moeda, 12500)}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              data-testid="valor-da-venda"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("Cancelar")}
            </Button>
            <Button
              type="submit"
              disabled={!valido || isPending}
              data-testid="valor-da-venda-confirmar"
            >
              {t("Registrar venda")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
