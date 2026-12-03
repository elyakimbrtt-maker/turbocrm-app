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

const EDICAO = "2026-12-03";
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
      texto: t("O CRM mudou de novo para deixar o atendimento mais rápido. Leva um minuto: veja o que tem de novo e onde fica."),
      onde: t("Use Próximo para avançar."),
    },
    {
      titulo: t("Notícias do dia no Início"),
      texto: t("Todo dia o Turbo Informa publica as notícias de motos e de juros que interessam ao cliente. Use para puxar assunto."),
      onde: t("Menu lateral › Início. Passe as notícias para o lado."),
    },
    {
      titulo: t("Workshop"),
      texto: t("O manual de atendimento virou baralhos de cartas. Leia a pergunta, vire a carta e marque o que você já domina."),
      onde: t("Menu lateral › Equipe › Workshop."),
    },
    {
      titulo: t("Quadro novo"),
      texto: t("Cada coluna tem a cor da etapa no topo, com a quantidade e o total em reais. Os cards mostram só o que importa."),
      onde: t("Funil › Quadro."),
    },
    {
      titulo: t("Cliente novo direto na etapa"),
      texto: t("O + no topo de cada coluna cadastra o cliente já naquela etapa, sem arrastar depois."),
      onde: t("Funil › + ao lado do número da coluna."),
    },
    {
      titulo: t("O negócio dentro da conversa"),
      texto: t("Na conversa, o negócio do cliente fica logo abaixo do contato. Clique na barra para mudar a etapa, ou em Venda e Perdido para fechar. A ficha (CPF, moto, entrada, CNH) se edita ali mesmo."),
      onde: t("Conversa › painel da direita."),
    },
    {
      titulo: t("Menu Mais"),
      texto: t("Transferir, Arquivar, Marcar como pessoal e Ver contato agora ficam juntos no menu Mais, para o topo da conversa não ficar lotado."),
      onde: t("Conversa › botão Mais, no topo."),
    },
    {
      titulo: t("Respostas rápidas"),
      texto: t("As mensagens que você mais manda estão prontas, separadas por momento do atendimento. Um toque coloca o texto na caixa para você ajustar e enviar."),
      onde: t("Conversa › acima da caixa de mensagem."),
    },
    {
      titulo: t("Áudio vira texto"),
      texto: t("Os áudios que o cliente manda ganham a transcrição embaixo. Dá para ler sem ouvir."),
      onde: t("Na mensagem de áudio › Transcrição."),
    },
    {
      titulo: t("A Clarice sugere a resposta"),
      texto: t("Durante a semana a Clarice escreve uma sugestão e você decide: aprovar e enviar, ou rejeitar dizendo o que mudar. No fim de semana, de sábado 11h até segunda 9h, ela responde sozinha."),
      onde: t("Conversa › Resposta sugerida, acima da caixa de mensagem."),
    },
    {
      titulo: t("CPF e nascimento vão sozinhos para o card"),
      texto: t("Quando o cliente responde a ficha com CPF e data de nascimento, o CRM preenche o card dele. Só preenche o que estiver vazio, nunca apaga o que você escreveu."),
      onde: t("Card do cliente › campos CPF e Data de nascimento."),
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
