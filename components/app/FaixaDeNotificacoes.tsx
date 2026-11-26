"use client";
/**
 * TurboCRM: o push só chega a quem ATIVOU neste aparelho — e a tela de
 * Notificações é uma que ninguém abre por acaso (em 11/2026 havia zero
 * aparelhos inscritos). Esta faixa pede a ativação na tela em que o consultor
 * já está, com um toque. No iPhone o navegador só entrega push ao app
 * instalado na Tela de Início, então ali a faixa ensina esse passo.
 */
import { useEffect, useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { useNotificationPermission } from "@/hooks/notifications/useNotificationPermission";

const CHAVE_ADIADO = "turbocrm.faixa-notificacoes.adiada-ate";
const ADIA_POR_MS = 24 * 60 * 60 * 1000;

type Caso = "ativar" | "instalar-iphone" | "bloqueado" | null;

function adiada(): boolean {
  try {
    return Number(window.localStorage.getItem(CHAVE_ADIADO) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

function ehIphoneForaDoApp(): boolean {
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const instalado =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !instalado;
}

export function FaixaDeNotificacoes() {
  const t = useT();
  const { permission, request } = useNotificationPermission();
  const [caso, setCaso] = useState<Caso>(null);

  useEffect(() => {
    if (adiada()) return setCaso(null);
    if (ehIphoneForaDoApp()) return setCaso("instalar-iphone");
    if (permission === "default") return setCaso("ativar");
    if (permission === "denied") return setCaso("bloqueado");
    setCaso(null);
  }, [permission]);

  if (!caso) return null;

  function adiar() {
    try {
      window.localStorage.setItem(CHAVE_ADIADO, String(Date.now() + ADIA_POR_MS));
    } catch {
      // armazenamento bloqueado: só some nesta tela
    }
    setCaso(null);
  }

  const texto =
    caso === "ativar"
      ? t("Ative as notificações neste aparelho para saber na hora quando chegar cliente ou mensagem.")
      : caso === "instalar-iphone"
        ? t("No iPhone: toque em Compartilhar › Adicionar à Tela de Início, abra o CRM pelo ícone e ative as notificações.")
        : t("As notificações estão bloqueadas neste navegador. Libere nas configurações do site para receber os avisos.");

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-100/95 px-4 py-2 text-sm text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/70 dark:text-amber-50"
      data-testid="faixa-de-notificacoes"
    >
      <span className="flex items-center gap-2">
        <span aria-hidden>🔔</span>
        {texto}
      </span>
      <span className="flex items-center gap-2">
        {caso === "ativar" && (
          <button
            type="button"
            className="rounded-md bg-amber-900 px-3 py-1.5 text-xs font-medium text-amber-50"
            onClick={() => void request()}
            data-testid="faixa-de-notificacoes-ativar"
          >
            {t("Ativar notificações")}
          </button>
        )}
        <button type="button" className="text-xs underline underline-offset-2" onClick={adiar}>
          {t("Agora não")}
        </button>
      </span>
    </div>
  );
}
