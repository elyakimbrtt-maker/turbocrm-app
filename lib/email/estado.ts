import { lerSmtp } from "@/lib/email/config";
import { isEmailConfigured } from "@/lib/email/resend";
import { isSmtpConfigured } from "@/lib/email/smtp";

/**
 * Nenhum caminho de e-mail: nem SMTP (host E remetente), nem Resend. Só com o
 * banco tendo RESPONDIDO: um soluço dele não vira "sem e-mail".
 *
 * A Resend conta porque o kit (`sincronizar_smtp_do_gotrue`, em
 * `hostgator-setup-kit/_common.sh`) a leva ao serviço de login quando não há
 * SMTP. Sem isso a tela recusava "esqueci a senha" numa instalação que envia.
 */
async function semEmailRespondido(): Promise<boolean> {
  const { config, bancoRespondeu } = await lerSmtp();
  return bancoRespondeu && !isSmtpConfigured(config) && !(await isEmailConfigured());
}

/**
 * A INSTALAÇÃO NÃO TEM E-MAIL DE LOGIN — a mesma resposta para quem DECIDE (o
 * "esqueci a senha", #2755) e quem AVISA (o painel de atualização). Só no
 * servidor único: fora dele o login tem e-mail próprio.
 *
 * Limite aceito: quem pôs SMTP direto no `.env` do Supabase, sem passar pela
 * tela, ouve "sem SMTP" com um e-mail que sairia.
 */
export async function semSmtpNaInstalacao(): Promise<boolean> {
  if (process.env.SINGLE_SERVER !== "1") return false;
  return semEmailRespondido();
}

/** A tarja "Sem SMTP configurado" do painel do admin: vale em qualquer topologia. */
export async function instalacaoSemSmtp(): Promise<boolean> {
  return semEmailRespondido();
}
