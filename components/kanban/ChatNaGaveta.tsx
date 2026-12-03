"use client";
import Link from "next/link";

import { ChatThread } from "@/components/inbox/ChatThread";
import { Composer } from "@/components/inbox/Composer";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useConversation } from "@/hooks/inbox/useConversation";
import { composerBloqueadoAteAssumir } from "@/lib/inbox/bloqueio-ate-assumir";
import { ArrowRight } from "@/lib/ui/icons";

/**
 * TurboCRM — O CHAT EMPILHADO (à moda do Bitrix24): a conversa abre numa segunda
 * gaveta por cima do card, e fechar volta ao card e depois ao quadro, sem sair
 * da tela. Reaproveita a conversa e a caixa de resposta do Inbox; o que é de
 * gestão (transferir, arquivar, assumir) continua no Inbox, pelo link do topo.
 */
export function ChatNaGaveta({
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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
        data-testid="chat-na-gaveta"
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3 pr-12">
          <SheetTitle className="min-w-0 flex-1 truncate text-base">{nome}</SheetTitle>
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
      </SheetContent>
    </Sheet>
  );
}
