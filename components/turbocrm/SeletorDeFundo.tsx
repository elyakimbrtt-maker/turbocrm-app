"use client";

/**
 * TurboCRM — o papel de parede atrás do sistema, escolhido por quem usa.
 *
 * É preferência de cada pessoa neste navegador (como o tema claro/escuro): fica
 * no `localStorage` e no atributo `data-fundo` do `<html>`, que o script de
 * tema de `app/layout.tsx` já grava antes da primeira pintura — sem piscar o
 * fundo errado ao abrir. O CSS (`.tcrm-casca` em `app/turbocrm.css`) só mostra
 * a imagem no tema escuro: as imagens são escuras, e no claro virariam manchas.
 *
 * A imagem própria também mora só neste navegador, reduzida, em
 * `turbocrm-fundo-imagem`, e chega ao CSS pela variável `--tcrm-fundo-proprio`.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useT } from "@/hooks/i18n/useT";
import { reduzirImagem } from "@/lib/turbocrm/reduzir-imagem";
import { cn } from "@/lib/utils";

export const CHAVE_DO_FUNDO = "turbocrm-fundo";
export const CHAVE_DA_IMAGEM = "turbocrm-fundo-imagem";

const FUNDOS = [
  { id: "luz", nome: "Luz vermelha", miniatura: "/turbocrm/fundos/luz.webp" },
  { id: "onda", nome: "Onda", miniatura: "/turbocrm/fundos/onda.webp" },
  { id: "nenhum", nome: "Sem papel de parede", miniatura: null },
] as const;

type IdDoFundo = (typeof FUNDOS)[number]["id"] | "proprio";

const BOTAO =
  "h-8 w-11 overflow-hidden rounded-md border border-border bg-cover bg-center transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const MARCADO = "ring-2 ring-accent ring-offset-2 ring-offset-surface";
const VAZIO = "flex items-center justify-center bg-surface text-[10px] text-text-muted";

/** Mesmo `<style>` que o script de `app/layout.tsx` cria antes da primeira pintura. */
function pintarPropria(imagem: string) {
  let estilo = document.getElementById("tcrm-fundo-proprio");
  if (!estilo) {
    estilo = document.createElement("style");
    estilo.id = "tcrm-fundo-proprio";
    document.head.appendChild(estilo);
  }
  estilo.textContent = `:root{--tcrm-fundo-proprio:url("${imagem}")}`;
}

export function SeletorDeFundo() {
  const t = useT();
  const [atual, setAtual] = useState<IdDoFundo>("nenhum");
  const [propria, setPropria] = useState<string | null>(null);

  useEffect(() => {
    const lido = document.documentElement.getAttribute("data-fundo");
    if (lido === "proprio" || FUNDOS.some((f) => f.id === lido)) setAtual(lido as IdDoFundo);
    try {
      setPropria(window.localStorage.getItem(CHAVE_DA_IMAGEM));
    } catch {
      // Navegador sem armazenamento: sem imagem própria.
    }
  }, []);

  function escolher(id: IdDoFundo, imagem = propria) {
    setAtual(id);
    if (id === "proprio" && imagem) pintarPropria(imagem);
    document.documentElement.setAttribute("data-fundo", id);
    try {
      window.localStorage.setItem(CHAVE_DO_FUNDO, id);
    } catch {
      // Navegador sem armazenamento: vale só até recarregar.
    }
  }

  function enviar() {
    // Campo criado na hora: o menu pode fechar enquanto a janela de arquivos está aberta.
    const campo = document.createElement("input");
    campo.type = "file";
    campo.accept = "image/*";
    campo.onchange = async () => {
      const arquivo = campo.files?.[0];
      if (!arquivo) return;
      const imagem = await reduzirImagem(arquivo, 1920).catch(() => null);
      if (!imagem) {
        toast.error(t("Não foi possível ler essa imagem. Use uma foto JPG ou PNG."));
        return;
      }
      try {
        window.localStorage.setItem(CHAVE_DA_IMAGEM, imagem);
      } catch {
        toast.error(t("Imagem grande demais para guardar neste aparelho."));
        return;
      }
      setPropria(imagem);
      escolher("proprio", imagem);
    };
    campo.click();
  }

  const nomeDaPropria = propria ? t("Minha imagem (clique de novo para trocar)") : t("Enviar minha imagem");

  return (
    <div className="flex items-center gap-1.5" role="radiogroup" aria-label={t("Papel de parede")}>
      {FUNDOS.map((f) => (
        <button
          key={f.id}
          type="button"
          role="radio"
          aria-checked={atual === f.id}
          aria-label={t(f.nome)}
          title={t(f.nome)}
          onClick={(e) => {
            // Dentro do menu da conta: escolher não deve fechar o menu.
            e.preventDefault();
            escolher(f.id);
          }}
          className={cn(BOTAO, atual === f.id && MARCADO, !f.miniatura && VAZIO)}
          style={f.miniatura ? { backgroundImage: `url(${f.miniatura})` } : undefined}
        >
          {f.miniatura ? null : "—"}
        </button>
      ))}
      <button
        type="button"
        role="radio"
        aria-checked={atual === "proprio"}
        aria-label={nomeDaPropria}
        title={nomeDaPropria}
        data-testid="fundo-proprio"
        onClick={(e) => {
          e.preventDefault();
          if (propria && atual !== "proprio") escolher("proprio");
          else enviar();
        }}
        className={cn(BOTAO, atual === "proprio" && MARCADO, !propria && cn(VAZIO, "text-base"))}
        style={propria ? { backgroundImage: `url("${propria}")` } : undefined}
      >
        {propria ? null : "+"}
      </button>
    </div>
  );
}
