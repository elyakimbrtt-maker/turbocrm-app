"use client";
/** TurboCRM — escolher ou remover a própria foto. Grava na hora, sem "Salvar". */
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import { reduzirImagem } from "@/lib/turbocrm/reduzir-imagem";

interface Props {
  url: string;
  nome: string;
  onTrocar: (url: string) => void;
}

export function FotoDePerfil({ url, nome, onTrocar }: Props) {
  const t = useT();
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);

  async function trocar(arquivo: File | null) {
    setEnviando(true);
    try {
      let init: RequestInit = { method: "DELETE" };
      if (arquivo) {
        const reduzida = await reduzirImagem(arquivo, 256, true).catch(() => null);
        if (!reduzida) {
          toast.error(t("Não foi possível ler essa imagem. Use uma foto JPG ou PNG."));
          return;
        }
        const corpo = new FormData();
        corpo.append("file", await (await fetch(reduzida)).blob(), "foto.jpg");
        init = { method: "POST", body: corpo };
      }
      const resposta = await fetch("/api/v1/me/avatar", init);
      const json = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        toast.error(t(json?.error?.message ?? "Não foi possível enviar a foto."));
        return;
      }
      onTrocar(json.data.avatar_url ?? "");
      toast.success(arquivo ? t("Foto atualizada.") : t("Foto removida."));
      router.refresh();
    } catch {
      toast.error(t("Não foi possível enviar a foto."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="foto">{t("Foto de perfil")}</Label>
      <div className="flex items-center gap-4">
        <Avatar className="h-16 w-16">
          {url && <AvatarImage src={url} alt="" className="object-cover" />}
          <AvatarFallback>{nome.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
        <input
          ref={entrada}
          id="foto"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const arquivo = e.target.files?.[0];
            e.target.value = "";
            if (arquivo) void trocar(arquivo);
          }}
        />
        <Button type="button" variant="outline" disabled={enviando} onClick={() => entrada.current?.click()}>
          {enviando ? t("Enviando…") : t("Escolher foto")}
        </Button>
        {url && (
          <Button type="button" variant="ghost" disabled={enviando} onClick={() => void trocar(null)}>
            {t("Remover foto")}
          </Button>
        )}
      </div>
    </div>
  );
}
