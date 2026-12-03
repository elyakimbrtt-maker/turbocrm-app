"use client";
import Link from "next/link";

import { ChatThread } from "@/components/inbox/ChatThread";
import { Composer } from "@/components/inbox/Composer";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useConversation } from "@/hooks/inbox/useConversation";
import { composerBloqueadoAteAssumir } from "@/lib/inbox/bloqueio-ate-assumir";
import { ArrowRight } from "@/lib/ui/icons";

/**
 * TurboCRM — O CHAT FLUTUANTE: a conversa abre numa janela no centro, por cima
 * do quadro (ou do card), e fechar volta para onde se estava, sem sair da tela. Reaproveita a conversa e a caixa de resposta do Inbox; o que é de
 * gestão (transferir, arquivar, assumir) continua no Inbox, pelo link do topo.
 */
export function ChatFlutuante({
  conversationId,
  open,
  onOpenChange,
}: {
  conversationId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const t = useT();
  const { user, activeOrg } = useAuth();
  const { data: conversa, isLoading } = useConversation(conversationId, open);
  const nome = conversa?.contacts?.display_name || conversa?.contacts?.name || t("Conversa");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(85vh,760px)] w-[calc(100vw-2rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0"
        data-testid="chat-flutuante"
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3 pr-12">
          <DialogTitle className="min-w-0 flex-1 truncate text-base">{nome}</DialogTitle>
          <Link
            href={`/app/inbox?id=${conversationId}`}
            className="flex shrink-0 items-center gap-1 text-xs text-text-muted hover:text-text"
          >
            {t("Abrir no Inbox")}
            <ArrowRight size={12} aria-hidden />
          </Link>
        </div>
        {isLoading || !conversa ? (
          <p className="p-4 text-sm text-text-muted">{isLoading ? t("Carregando...") : t("Conversa não encontrada.")}</p>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-hidden">
              <ChatThread
                conversationId={conversa.id}
                provider={conversa.channel_sessions?.provider ?? null}
                dono={{
                  userId: conversa.assigned_to_user_id ?? null,
                  nome: conversa.assigned_to_user_name ?? null,
                }}
                contatoId={conversa.contacts?.id ?? null}
              />
            </div>
            <Composer
              conversationId={conversa.id}
              disabled={conversa.status === "closed"}
              aguardandoAssumir={composerBloqueadoAteAssumir({
                ligada: activeOrg?.interface_settings?.bloquearAteAssumir === true,
                donoDaConversa: conversa.assigned_to_user_id,
                atendenteId: user.id,
              })}
              contactName={conversa.contacts?.name ?? null}
              contactDisplayName={conversa.contacts?.display_name}
              currentContactId={conversa.contact_id}
              usuarioId={user.id}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
