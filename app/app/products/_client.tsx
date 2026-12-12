"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { useT } from "@/hooks/i18n/useT";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { queryDaTela } from "@/lib/catalogo/busca-da-tela";
import { MAXIMO_DE_FOTOS } from "@/lib/catalogo/fotos";
import { formatCents } from "@/lib/money";
import type { Produto } from "@/lib/schemas/produtos";

import { DownloadSimple, ImageSquare, MagnifyingGlass, UploadSimple } from "@/lib/ui/icons";

import { EdicaoDoProduto } from "./_edicao";
import { enviarFoto } from "./_enviar-foto";
import { NovaMoto } from "./_nova";

interface Textos {
  titulo: string;
  vazio: string;
  vazioDica: string;
}

interface ResumoDaImportacao {
  total_linhas: number;
  criados: number;
  atualizados: number;
  erros: Array<{ linha: number; motivo: string }>;
  colunas_ignoradas: string[];
}

/**
 * As fotos de UM produto: pôr, tirar e trocar a ordem. A primeira é a capa, e é
 * na ordem daqui que o atendente de IA as manda ao cliente.
 *
 * Toda mudança vai ao servidor e volta pelo `router.refresh()`: as URLs são
 * assinadas pela página, e a lista que vale é a do banco.
 */
function FotosDoProduto({ produto, urls }: { produto: Produto; urls: Record<string, string> }) {
  const t = useT();
  const router = useRouter();
  const [ocupado, setOcupado] = React.useState(false);
  const entradaRef = React.useRef<HTMLInputElement>(null);
  const fotos = produto.fotos ?? [];

  async function subir(arquivos: File[]) {
    setOcupado(true);
    let falha: { motivo?: string } | null = null;
    for (const arquivo of arquivos.slice(0, MAXIMO_DE_FOTOS - fotos.length)) {
      falha = (await enviarFoto(produto.id, arquivo)) ?? falha;
    }
    if (falha) toast.error(falha.motivo ?? t("Não consegui enviar a foto."));
    else toast.success(t("Foto adicionada"));
    router.refresh();
    setOcupado(false);
    if (entradaRef.current) entradaRef.current.value = "";
  }

  async function gravarOrdem(nova: string[], aviso: string) {
    setOcupado(true);
    try {
      await apiClient.put(`/api/v1/products/${produto.id}/fotos`, { fotos: nova });
      toast.success(aviso);
      router.refresh();
    } catch (e) {
      showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  function mover(i: number, delta: -1 | 1) {
    const nova = [...fotos];
    [nova[i], nova[i + delta]] = [nova[i + delta]!, nova[i]!];
    void gravarOrdem(nova, t("Ordem das fotos salva"));
  }

  return (
    <div data-testid={`fotos-${produto.codigo}`}>
      <p className="mb-2 text-xs text-muted-foreground">
        {t("A primeira foto é a capa. O atendente de IA manda as fotos nesta ordem quando apresenta o produto.")}
      </p>
      <ul className="flex flex-wrap gap-3">
        {fotos.map((caminho, i) => (
          <li key={caminho} className="w-28" data-testid="foto-do-produto">
            {urls[caminho] ? (
              // URL assinada e curta, de outro host: `next/image` exigiria allowlist no build.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={urls[caminho]}
                alt={`${produto.nome} — ${t("foto")} ${i + 1}`}
                className="h-28 w-28 rounded-md border object-cover"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-md border text-xs text-muted-foreground">
                {t("Sem prévia")}
              </div>
            )}
            <div className="mt-1 flex justify-between">
              <Button
                variant="ghost"
                size="sm"
                disabled={ocupado || i === 0}
                onClick={() => mover(i, -1)}
                aria-label={t("Mover a foto para a esquerda")}
              >
                ←
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={ocupado}
                onClick={() => void gravarOrdem(fotos.filter((c) => c !== caminho), t("Foto removida"))}
                aria-label={t("Remover a foto")}
                data-testid="remover-foto"
              >
                ✕
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={ocupado || i === fotos.length - 1}
                onClick={() => mover(i, 1)}
                aria-label={t("Mover a foto para a direita")}
              >
                →
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <input
        ref={entradaRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="arquivo-foto"
        onChange={(e) => {
          const escolhidas = [...(e.target.files ?? [])];
          if (escolhidas.length > 0) void subir(escolhidas);
        }}
      />
      <div className="mt-3 flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          disabled={ocupado || fotos.length >= MAXIMO_DE_FOTOS}
          onClick={() => entradaRef.current?.click()}
          data-testid="adicionar-foto"
        >
          {t(ocupado ? "Salvando…" : "Adicionar foto")}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t("No máximo 5 fotos.")}
        </span>
      </div>
    </div>
  );
}

export function ProdutosClient({
  inicial,
  total,
  pagina,
  porPagina,
  buscaInicial,
  urlsDasFotos,
  podeEditar,
  textos,
}: {
  /** A página atual, já filtrada no servidor (ver `lib/catalogo/busca-da-tela.ts`). */
  inicial: Produto[];
  /** Quantos produtos casam com a busca no catálogo INTEIRO, não só nesta página. */
  total: number;
  pagina: number;
  porPagina: number;
  buscaInicial: string;
  urlsDasFotos: Record<string, string>;
  podeEditar: boolean;
  textos: Textos;
}) {
  const t = useT();
  const router = useRouter();
  const [busca, setBusca] = React.useState(buscaInicial);
  const [carregando, iniciarNavegacao] = React.useTransition();

  // A URL pode mudar sem passar pela caixa: Voltar/Avançar do navegador, ou um
  // link. A página não remonta quando só as searchParams mudam, então a caixa
  // precisa acompanhar — senão o debounce abaixo via a caixa diferente da URL e
  // mandava de volta para a busca antiga. Quando a URL muda POR CAUSA da caixa
  // (o termo já é o mesmo, sem os espaços das pontas), nada a fazer: reescrever
  // a caixa tiraria o espaço que a pessoa acabou de digitar.
  const [buscaDaUrl, setBuscaDaUrl] = React.useState(buscaInicial);
  if (buscaInicial !== buscaDaUrl) {
    setBuscaDaUrl(buscaInicial);
    if (busca.trim() !== buscaInicial) setBusca(buscaInicial);
  }
  const [criando, setCriando] = React.useState(false);
  const [planilhaAberta, setPlanilhaAberta] = React.useState(false);
  const [importando, setImportando] = React.useState(false);
  const [resumo, setResumo] = React.useState<ResumoDaImportacao | null>(null);
  const arquivoRef = React.useRef<HTMLInputElement>(null);
  const [fotosAbertas, setFotosAbertas] = React.useState<string | null>(null);
  const [editando, setEditando] = React.useState<string | null>(null);

  // A busca vai à URL — e a URL, ao servidor, que procura no catálogo INTEIRO.
  // Antes ela filtrava no navegador só os 500 que a página tinha trazido.
  const irPara = React.useCallback(
    (termo: string, novaPagina: number) => {
      const destino = queryDaTela(termo, novaPagina) || "?";
      iniciarNavegacao(() => router.replace(destino, { scroll: false }));
    },
    [router],
  );

  React.useEffect(() => {
    if (busca.trim() === buscaInicial) return;
    // Espera a pessoa parar de digitar: cada consulta conta o catálogo inteiro.
    const timer = window.setTimeout(() => irPara(busca, 1), 350);
    return () => window.clearTimeout(timer);
  }, [busca, buscaInicial, irPara]);

  const emEdicao = podeEditar ? inicial.find((p) => p.id === editando) : undefined;
  const emFotos = podeEditar ? inicial.find((p) => p.id === fotosAbertas) : undefined;

  const primeiro = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const ultimo = Math.min(pagina * porPagina, total);

  async function importar(arquivo: File) {
    setImportando(true);
    setResumo(null);
    try {
      const form = new FormData();
      form.append("file", arquivo);
      const res = await fetch("/api/v1/products/import", { method: "POST", body: form });
      const json = (await res.json()) as
        | { data: ResumoDaImportacao }
        | { error?: { message?: string } };
      if (!res.ok || !("data" in json)) {
        const msg = "error" in json ? json.error?.message : undefined;
        toast.error(msg ?? t("Não consegui ler essa planilha."));
        return;
      }
      // O resumo fica NA TELA, não num toast que some em 4 segundos: quem
      // importou 300 produtos precisa ler quais linhas foram recusadas e por quê.
      setResumo(json.data);
      setPlanilhaAberta(false);
      router.refresh();
    } catch {
      toast.error(t("Não consegui enviar o arquivo."));
    } finally {
      setImportando(false);
      if (arquivoRef.current) arquivoRef.current.value = "";
    }
  }

  async function alternarAtivo(p: Produto) {
    try {
      await apiClient.patch(`/api/v1/products/${p.id}`, { ativo: !p.ativo });
      toast.success(t(p.ativo ? "Produto desativado" : "Produto reativado"));
      router.refresh();
    } catch (e) {
      showApiError(e);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl" data-testid="tela-produtos">
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-semibold">{textos.titulo}</h1>
        <div className="relative order-last w-full sm:order-none sm:w-64">
          <MagnifyingGlass
            size={15}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-subtle"
          />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder={t("Buscar por nome ou marca")}
            aria-label={t("Buscar por nome ou marca")}
            className="pl-9"
            data-testid="busca-produto"
          />
        </div>
        {podeEditar ? (
          <>
            <input
              ref={arquivoRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              data-testid="arquivo-planilha"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importar(f);
              }}
            />
            <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => setPlanilhaAberta(true)}
                data-testid="carregar-planilha"
              >
                <UploadSimple size={16} aria-hidden /> {t("Carregar planilha")}
              </Button>
              <Button onClick={() => setCriando(true)} data-testid="novo-produto">
                {t("Novo produto")}
              </Button>
            </div>
          </>
        ) : null}
      </header>

      {resumo ? (
        <div className="mb-6 rounded-lg border p-4 text-sm" data-testid="resumo-importacao">
          <p className="font-medium">
            {resumo.criados} {t("novos")} · {resumo.atualizados} {t("atualizados")} ·{" "}
            {resumo.total_linhas} {t("linhas na planilha")}
          </p>
          {resumo.colunas_ignoradas.length > 0 ? (
            <p className="mt-2 text-muted-foreground">
              {t("Não usei estas colunas:")} {resumo.colunas_ignoradas.join(", ")}.
            </p>
          ) : null}
          {resumo.erros.length > 0 ? (
            <div className="mt-3">
              <p className="font-medium">{t("Linhas que não entraram:")}</p>
              <ul className="mt-1 space-y-0.5 wrap-anywhere text-muted-foreground">
                {resumo.erros.slice(0, 20).map((e) => (
                  <li key={`${e.linha}-${e.motivo}`}>
                    {t("Linha")} {e.linha}: {e.motivo}
                  </li>
                ))}
              </ul>
              {resumo.erros.length > 20 ? (
                <p className="mt-1 text-muted-foreground">
                  {t("…e mais")} {resumo.erros.length - 20}.
                </p>
              ) : null}
            </div>
          ) : null}
          <button className="mt-3 text-xs underline" onClick={() => setResumo(null)}>
            {t("Fechar")}
          </button>
        </div>
      ) : null}

      {podeEditar ? <NovaMoto aberto={criando} aoFechar={() => setCriando(false)} /> : null}

      {inicial.length === 0 && buscaInicial !== "" ? (
        <div className="rounded-lg border border-dashed p-8 text-center" data-testid="produtos-busca-vazia">
          <p className="font-medium">{t("Nenhum produto encontrado para essa busca")}</p>
        </div>
      ) : inicial.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center" data-testid="produtos-vazio">
          <p className="font-medium">{textos.vazio}</p>
          <p className="mt-1 text-sm text-muted-foreground">{textos.vazioDica}</p>
        </div>
      ) : (
        <ul
          className={`grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 ${carregando ? "opacity-60" : ""}`}
          aria-busy={carregando}
          data-testid="lista-produtos"
        >
          {inicial.map((p) => {
            const capa = p.fotos?.[0] ? urlsDasFotos[p.fotos[0]] : undefined;
            const resumoDaFicha = (p.especificacoes ?? [])
              .slice(0, 3)
              .map((e) => e.valor)
              .join(" · ");
            return (
              <li
                key={p.id}
                data-testid={`produto-${p.codigo}`}
                className={`flex flex-col overflow-hidden rounded-xl border border-border bg-surface ${p.ativo ? "" : "opacity-60"}`}
              >
                {capa ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={capa} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-surface-elevated text-text-subtle">
                    <ImageSquare size={28} aria-hidden />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-3">
                  <p className="truncate text-sm font-medium" title={p.nome}>
                    {p.nome}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {p.ativo ? [p.marca, resumoDaFicha].filter(Boolean).join(" · ") : t("Desativado")}
                  </p>
                  <p className="mt-2 text-base font-semibold tabular-nums">{formatCents(p.preco_cents, p.moeda)}</p>
                  {p.controla_estoque ? (
                    <p className="text-xs text-muted-foreground">
                      {p.quantidade} {t("em estoque")}
                    </p>
                  ) : null}
                  {podeEditar ? (
                    <div className="-mx-1 mt-2 flex flex-wrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="px-2 text-xs"
                        onClick={() => setEditando(p.id)}
                        data-testid={`editar-${p.codigo}`}
                      >
                        {t("Editar")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="px-2 text-xs"
                        onClick={() => setFotosAbertas(p.id)}
                        data-testid={`abrir-fotos-${p.codigo}`}
                      >
                        {t("Fotos")} ({p.fotos?.length ?? 0})
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="px-2 text-xs"
                        onClick={() => void alternarAtivo(p)}
                        data-testid={`alternar-${p.codigo}`}
                      >
                        {t(p.ativo ? "Desativar" : "Reativar")}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={podeEditar && planilhaAberta} onOpenChange={(v) => !importando && setPlanilhaAberta(v)}>
        <DialogContent className="max-w-lg" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("Cadastrar vários produtos de uma vez")}</DialogTitle>
          </DialogHeader>
          <ol className="space-y-5 text-sm">
            <li>
              <p className="font-medium">{t("1. Baixe a planilha modelo")}</p>
              {/* Download, não navegação: a rota devolve `content-disposition: attachment`. */}
              <Button asChild variant="outline" size="sm" className="mt-2 gap-2">
                <a href="/api/v1/products/import" download="modelo-catalogo.csv" data-testid="modelo-planilha">
                  <DownloadSimple size={16} aria-hidden /> {t("Baixar planilha modelo")}
                </a>
              </Button>
            </li>
            <li>
              <p className="font-medium">{t("2. Preencha um produto por linha e salve em CSV")}</p>
              <p className="mt-1 text-xs wrap-anywhere text-muted-foreground" data-testid="formato-da-foto">
                {t(
                  "Na coluna foto, cole o link da imagem (JPG ou PNG, até 5 MB). Para até 5 fotos, separe os links com | — a primeira é a capa.",
                )}
              </p>
            </li>
            <li>
              <p className="font-medium">{t("3. Envie a planilha preenchida")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("Produto que já existe é atualizado, não duplica.")}
              </p>
              <Button
                className="mt-2 gap-2"
                disabled={importando}
                onClick={() => arquivoRef.current?.click()}
                data-testid="importar-planilha"
              >
                <UploadSimple size={16} aria-hidden /> {t(importando ? "Importando…" : "Escolher planilha")}
              </Button>
            </li>
          </ol>
        </DialogContent>
      </Dialog>
      <Dialog open={!!emEdicao} onOpenChange={(v) => !v && setEditando(null)}>
        {emEdicao ? (
          <DialogContent className="max-w-xl" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>{emEdicao.nome}</DialogTitle>
            </DialogHeader>
            <EdicaoDoProduto key={emEdicao.id} produto={emEdicao} aoFechar={() => setEditando(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
      <Dialog open={!!emFotos} onOpenChange={(v) => !v && setFotosAbertas(null)}>
        {emFotos ? (
          <DialogContent className="max-w-xl" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>
                {t("Fotos")} · {emFotos.nome}
              </DialogTitle>
            </DialogHeader>
            <FotosDoProduto produto={emFotos} urls={urlsDasFotos} />
          </DialogContent>
        ) : null}
      </Dialog>

      {total > 0 ? (
        <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground" data-testid="paginacao-produtos">
          <span className="tabular-nums" data-testid="contagem-produtos">
            {primeiro}–{ultimo} {t("de")} {total}
          </span>
          {total > porPagina ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagina <= 1 || carregando}
                onClick={() => irPara(busca, pagina - 1)}
                data-testid="pagina-anterior"
              >
                {t("Página anterior")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={ultimo >= total || carregando}
                onClick={() => irPara(busca, pagina + 1)}
                data-testid="proxima-pagina"
              >
                {t("Próxima página")}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
