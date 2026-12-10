"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { comSugeridas, semVazias, type Especificacao } from "@/lib/catalogo/especificacoes";
import { MAXIMO_DE_FOTOS } from "@/lib/catalogo/fotos";
import { precoParaCentavos, type Produto } from "@/lib/schemas/produtos";
import { randomId } from "@/lib/random-id";
import { ImageSquare, X } from "@/lib/ui/icons";

import { FichaTecnica } from "./_ficha";
import { enviarFoto } from "./_enviar-foto";

const VAZIO = {
  nome: "",
  marca: "",
  preco: "",
  descricao: "",
  codigo: "",
  categoria: "",
  custo: "",
  quantidade: "1",
  controla_estoque: false,
};

/** Sem código digitado, o nome vira a identidade, com um sufixo: duas usadas do mesmo modelo são duas linhas. */
function codigoAutomatico(nome: string): string {
  return `${nome.slice(0, 50).trim()} ${randomId().slice(0, 4)}`;
}

/** Cadastro em uma tela só: fotos, preço e ficha de uma vez. */
export function NovaMoto({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const t = useT();
  const router = useRouter();
  const [r, setR] = React.useState(VAZIO);
  const [ficha, setFicha] = React.useState<Especificacao[]>(() => comSugeridas([]));
  const [fotos, setFotos] = React.useState<Array<{ arquivo: File; url: string }>>([]);
  const [salvando, setSalvando] = React.useState(false);
  const entrada = React.useRef<HTMLInputElement>(null);

  function limpar() {
    fotos.forEach((f) => URL.revokeObjectURL(f.url));
    setR(VAZIO);
    setFicha(comSugeridas([]));
    setFotos([]);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const preco_cents = precoParaCentavos(r.preco);
    if (preco_cents === null) return void toast.error(t("Preço inválido. Escreva assim: 5.499,00"));
    const custo_cents = r.custo.trim() === "" ? null : precoParaCentavos(r.custo);
    if (r.custo.trim() !== "" && custo_cents === null) return void toast.error(t("Custo inválido."));

    setSalvando(true);
    try {
      const { data } = await apiClient.post<{ data: Produto }>("/api/v1/products", {
        codigo: r.codigo.trim() || codigoAutomatico(r.nome),
        nome: r.nome.trim(),
        ...(r.marca.trim() ? { marca: r.marca.trim() } : {}),
        ...(r.categoria.trim() ? { categoria: r.categoria.trim() } : {}),
        ...(r.descricao.trim() ? { descricao: r.descricao.trim() } : {}),
        preco_cents,
        custo_cents,
        controla_estoque: r.controla_estoque,
        quantidade: r.controla_estoque ? Number(r.quantidade) || 0 : 0,
        especificacoes: semVazias(ficha),
      });
      // O produto já entrou: foto que falhar não pode parecer cadastro perdido.
      let falhas = 0;
      for (const f of fotos) if (await enviarFoto(data.id, f.arquivo)) falhas += 1;
      if (falhas > 0) toast.error(t("O produto entrou, mas {n} foto(s) não subiram. Tente de novo em Fotos.").replace("{n}", String(falhas)));
      else toast.success(t("Produto cadastrado"));
      limpar();
      aoFechar();
      router.refresh();
    } catch (err) {
      showApiError(err);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && !salvando && aoFechar()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("Novo produto")}</DialogTitle>
          <DialogDescription>{t("O que você preencher aqui vai pronto para o cliente na conversa.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void salvar(e)} data-testid="form-produto">
          <div className="flex flex-wrap gap-2">
            {fotos.map((f, i) => (
              <div key={f.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="" className="h-20 w-20 rounded-lg object-cover" />
                <button
                  type="button"
                  aria-label={t("Remover a foto")}
                  onClick={() => {
                    URL.revokeObjectURL(f.url);
                    setFotos(fotos.filter((_, j) => j !== i));
                  }}
                  className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white"
                >
                  <X size={12} aria-hidden />
                </button>
              </div>
            ))}
            {fotos.length < MAXIMO_DE_FOTOS ? (
              <button
                type="button"
                onClick={() => entrada.current?.click()}
                className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border-strong text-xs text-muted-foreground hover:text-text"
              >
                <ImageSquare size={20} aria-hidden />
                {t("Fotos")}
              </button>
            ) : null}
            <input
              ref={entrada}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              data-testid="fotos-do-novo"
              onChange={(e) => {
                const novas = [...(e.target.files ?? [])].slice(0, MAXIMO_DE_FOTOS - fotos.length);
                setFotos([...fotos, ...novas.map((arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }))]);
                e.target.value = "";
              }}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="col-span-2 text-sm">
              {t("Nome")}
              <Input
                value={r.nome}
                onChange={(e) => setR({ ...r, nome: e.target.value })}
                required
                minLength={2}
                className="mt-1"
                data-testid="produto-nome"
              />
            </label>
            <label className="text-sm">
              {t("Marca")}
              <Input value={r.marca} onChange={(e) => setR({ ...r, marca: e.target.value })} className="mt-1" />
            </label>
            <label className="text-sm">
              {t("Preço de venda")}
              <Input
                value={r.preco}
                onChange={(e) => setR({ ...r, preco: e.target.value })}
                required
                inputMode="decimal"
                placeholder="15.900,00"
                className="mt-1"
                data-testid="produto-preco"
              />
            </label>
          </div>

          <FichaTecnica valor={ficha} onChange={setFicha} />

          <label className="mt-4 block text-sm">
            {t("Descrição")} <span className="text-muted-foreground">{t("(opcional)")}</span>
            <Textarea
              value={r.descricao}
              onChange={(e) => setR({ ...r, descricao: e.target.value })}
              rows={2}
              maxLength={2000}
              className="mt-1"
            />
          </label>

          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-muted-foreground" data-testid="mais-opcoes">
              {t("Mais opções")}
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label>
                {t("Código")}
                <Input
                  value={r.codigo}
                  onChange={(e) => setR({ ...r, codigo: e.target.value })}
                  maxLength={60}
                  placeholder={t("Automático")}
                  className="mt-1"
                  data-testid="produto-codigo"
                />
              </label>
              <label>
                {t("Categoria")}
                <Input value={r.categoria} onChange={(e) => setR({ ...r, categoria: e.target.value })} className="mt-1" />
              </label>
              <label>
                {t("Custo")}
                <Input
                  value={r.custo}
                  onChange={(e) => setR({ ...r, custo: e.target.value })}
                  inputMode="decimal"
                  className="mt-1"
                />
                <span className="mt-1 block text-xs text-muted-foreground">{t("Não aparece para o cliente.")}</span>
              </label>
              <div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={r.controla_estoque}
                    onChange={(e) => setR({ ...r, controla_estoque: e.target.checked })}
                    data-testid="produto-controla-estoque"
                  />
                  {t("Controlar estoque deste produto")}
                </label>
                {r.controla_estoque ? (
                  <Input
                    value={r.quantidade}
                    onChange={(e) => setR({ ...r, quantidade: e.target.value })}
                    inputMode="numeric"
                    aria-label={t("Quantidade")}
                    className="mt-1 w-24"
                  />
                ) : null}
              </div>
            </div>
          </details>

          <Button type="submit" disabled={salvando} className="mt-5 w-full" data-testid="salvar-produto">
            {t(salvando ? "Salvando…" : "Salvar produto")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
