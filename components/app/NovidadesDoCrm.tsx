"use client";
/**
 * TurboCRM: o tutorial das mudanças, aberto UMA vez por aparelho no primeiro
 * acesso depois da atualização. Os consultores não leem changelog, e cada
 * recurso novo (Estoque, enviar moto, guardar documento, valor da venda) só
 * vale se eles souberem onde fica. Para mostrar de novo numa próxima leva de
 * mudanças, troque `EDICAO` e reescreva `PASSOS`.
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
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

const EDICAO = "2026-12-01";
const CHAVE_VISTA = "turbocrm.novidades.vista";

interface Passo {
  titulo: string;
  texto: string;
  onde: string;
}

export function NovidadesDoCrm() {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  const [i, setI] = useState(0);

  const PASSOS: Passo[] = [
    {
      titulo: t("Novidades no CRM"),
      texto: t(
        "O CRM ganhou várias mudanças para agilizar o atendimento. Leva menos de um minuto: veja onde fica cada uma.",
      ),
      onde: t("Use Próximo para avançar."),
    },
    {
      titulo: t("No celular: lista no lugar do quadro"),
      texto: t(
        "No celular o funil abre como uma lista, parecida com o WhatsApp. O botão verde abre a conversa do cliente; tocando no nome você vê os detalhes.",
      ),
      onde: t(
        "Funil › no celular. Filtros fica no botão Filtros; Novo negócio é o botão redondo no canto.",
      ),
    },
    {
      titulo: t("Ative as notificações"),
      texto: t(
        "Para saber na hora quando chegar cliente ou mensagem, ative as notificações neste aparelho pela faixa amarela no topo.",
      ),
      onde: t(
        "No iPhone: Compartilhar › Adicionar à Tela de Início, abra o CRM pelo ícone e ative.",
      ),
    },
    {
      titulo: t("Aba Inbox ao lado do funil"),
      texto: t("Do funil você vai direto para as conversas, sem procurar no menu."),
      onde: t("Funil › aba Inbox, ao lado de Quadro e Lista."),
    },
    {
      titulo: t("Etapa FOLLOW-UP"),
      texto: t(
        "A etapa Qualificado agora se chama FOLLOW-UP. Os clientes da Eloysa foram divididos entre Guilherme e Felipe e estão nessa etapa para retomar o contato.",
      ),
      onde: t("Funil › coluna FOLLOW-UP."),
    },
    {
      titulo: t("Estoque de motos"),
      texto: t(
        "Cadastre as motos com fotos, preço e descrição. É de lá que você envia a moto para o cliente.",
      ),
      onde: t("Menu lateral › Estoque › Novo produto."),
    },
    {
      titulo: t("Enviar uma moto pela conversa"),
      texto: t(
        "Na conversa com o cliente, escolha a moto e ela vai com as fotos, o preço e a descrição.",
      ),
      onde: t("Conversa › botão + › Moto do estoque."),
    },
    {
      titulo: t("Guardar documentos no card"),
      texto: t(
        "O cliente mandou CNH, RG ou contrato pelo WhatsApp? Guarde no card dele com um toque, sem baixar nada.",
      ),
      onde: t("Na mensagem com o arquivo › menu da mensagem › Guardar no card do cliente."),
    },
    {
      titulo: t("Quadro mais limpo"),
      texto: t(
        "O quadro agora abre compacto, com colunas mais estreitas, para caber mais clientes na tela.",
      ),
      onde: t("Funil › Quadro."),
    },
    {
      titulo: t("Valor da venda obrigatório"),
      texto: t(
        "Ao marcar uma venda como ganha, o CRM pede o valor da moto. É com ele que sai o relatório de vendas do mês.",
      ),
      onde: t("Arraste o card para VENDA ou use Marcar como ganho e informe o valor."),
    },
  ];

  useEffect(() => {
    try {
      if (window.localStorage.getItem(CHAVE_VISTA) !== EDICAO) setAberto(true);
    } catch {
      // armazenamento bloqueado: não insiste a cada tela
    }
  }, []);

  function fechar() {
    try {
      window.localStorage.setItem(CHAVE_VISTA, EDICAO);
    } catch {
      // sem armazenamento, só fecha
    }
    setAberto(false);
  }

  const passo = PASSOS[i]!;
  const ultimo = i === PASSOS.length - 1;

  return (
    <Dialog open={aberto} onOpenChange={(v) => (v ? setAberto(true) : fechar())}>
      <DialogContent className="max-w-md" data-testid="novidades-do-crm">
        <DialogHeader>
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {i + 1} / {PASSOS.length}
          </p>
          <DialogTitle>{passo.titulo}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-foreground">
            {passo.texto}
          </DialogDescription>
        </DialogHeader>
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">{passo.onde}</p>
        <div className="flex justify-center gap-1.5" aria-hidden>
          {PASSOS.map((_, n) => (
            <span
              key={n}
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                n === i ? "bg-foreground" : "bg-muted-foreground/30",
              )}
            />
          ))}
        </div>
        <DialogFooter className="flex-row justify-between gap-2 sm:justify-between">
          <Button type="button" variant="ghost" onClick={fechar}>
            {t("Pular")}
          </Button>
          <div className="flex gap-2">
            {i > 0 && (
              <Button type="button" variant="outline" onClick={() => setI(i - 1)}>
                {t("Voltar")}
              </Button>
            )}
            <Button
              type="button"
              onClick={() => (ultimo ? fechar() : setI(i + 1))}
              data-testid="novidades-proximo"
            >
              {ultimo ? t("Entendi") : t("Próximo")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
