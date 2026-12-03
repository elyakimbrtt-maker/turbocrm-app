"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { Stage } from "@/lib/kanban/types";
import { lerDocumento, mascararDocumento, mascararTelefone } from "@/lib/turbocrm/documento";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  pipelineId: string;
  stages: Stage[];
  /** Abre o formulário completo (valor, etapa, tags…). */
  onCadastroCompleto: () => void;
  /** TurboCRM: etapa escolhida pelo "+" da coluna; sem ela, a primeira do funil. */
  etapaId?: string | null;
}

interface Existente {
  id: string;
  title: string;
}

/**
 * TurboCRM: o cadastro do consultor em três campos — nome, telefone, CPF/CNPJ.
 * O lead nasce na primeira etapa do funil. Se o telefone já é de um contato com
 * negócio aberto NESTE funil, não cria outro: oferece abrir o que já existe.
 */
export function CadastroRapidoDeLead({ open, onOpenChange, pipelineId, stages, onCadastroCompleto, etapaId }: Props) {
  const t = useT();
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [documento, setDocumento] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [existente, setExistente] = useState<Existente | null>(null);

  const abertas = [...stages]
    .filter((s) => !s.is_won && !s.is_lost && !s.is_archived)
    .sort((a, b) => a.position - b.position);
  const primeiraEtapa = abertas.find((s) => s.id === etapaId) ?? abertas[0];
  const digitosDoTelefone = telefone.replace(/\D/g, "");
  // TurboCRM: telefone só de zeros (00000) = cliente de TESTE. Nasce sem telefone,
  // sem CPF (0000 é aceito) e com a tag "teste", para a equipe treinar o cadastro.
  const ehTeste = /^0{4,}$/.test(digitosDoTelefone);
  const documentoDeTeste = ehTeste && /^0+$/.test(documento.replace(/\D/g, ""));
  const doc = documentoDeTeste ? ({ tipo: "vazio" } as const) : lerDocumento(documento);
  const erroDoTelefone =
    !ehTeste && digitosDoTelefone.length > 0 && digitosDoTelefone.length < 10
      ? t("Telefone com DDD: 10 ou 11 números")
      : null;
  const erroDoDocumento = doc.tipo === "invalido" && documento.replace(/\D/g, "").length >= 11 ? t(doc.motivo) : null;
  const pode =
    nome.trim().length >= 2 &&
    (ehTeste || digitosDoTelefone.length >= 10) &&
    doc.tipo !== "invalido" &&
    Boolean(primeiraEtapa) &&
    !salvando;

  function fechar(v: boolean) {
    if (!v) {
      setNome("");
      setTelefone("");
      setDocumento("");
      setNascimento("");
      setExistente(null);
    }
    onOpenChange(v);
  }

  function abrirNegocio(id: string) {
    window.location.assign(`/app/pipelines/${pipelineId}?lead=${id}`);
  }

  async function contatoDoCadastro(): Promise<{ id: string; novo: boolean }> {
    const corpo: Record<string, unknown> = ehTeste
      ? { name: nome.trim(), source: "manual", tags: ["teste"] }
      : { name: nome.trim(), phone_number: `+55${digitosDoTelefone}`, source: "manual" };
    if (doc.tipo === "cpf") corpo.cpf = doc.digitos;
    if (nascimento) corpo.birthdate = nascimento;
    // shortcut: CNPJ vai em custom_fields do contato; promover a coluna se virar filtro/relatório.
    if (doc.tipo === "cnpj") corpo.custom_fields = { cnpj: doc.digitos };
    try {
      const r = await apiClient.post<{ data: { id: string } }>("/api/v1/contacts", corpo);
      return { id: r.data.id, novo: true };
    } catch (err) {
      const id = err instanceof ApiError && err.code === "contact_exists" ? err.details?.contact_id : null;
      // O telefone já é de alguém: usa esse contato. CPF/e-mail repetido de OUTRO contato sobe o erro.
      if (typeof id === "string" && err instanceof ApiError && /telefone|teléfono|phone/i.test(err.message)) {
        return { id, novo: false };
      }
      throw err;
    }
  }

  async function salvar() {
    if (!pode || !primeiraEtapa) return;
    setSalvando(true);
    try {
      const contato = await contatoDoCadastro();
      if (!contato.novo) {
        const resumo = await apiClient
          .get<{ data: { leads: Array<{ id: string; title: string; status: string; pipeline_id: string }> } }>(
            `/api/v1/contacts/${contato.id}/crm-summary`,
          )
          .catch(() => null);
        const aberto = resumo?.data.leads.find((l) => l.status === "open" && l.pipeline_id === pipelineId);
        if (aberto) {
          setExistente({ id: aberto.id, title: aberto.title });
          return;
        }
      }
      const r = await apiClient.post<{ data: { id: string } }>("/api/v1/leads", {
        pipeline_id: pipelineId,
        stage_id: primeiraEtapa.id,
        title: nome.trim(),
        contact_id: contato.id,
      });
      await qc.invalidateQueries({ queryKey: ["board", pipelineId] });
      toast.success(t("Cliente cadastrado"));
      fechar(false);
      abrirNegocio(r.data.id);
    } catch (err) {
      showApiError(err);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("Novo cliente")}</DialogTitle>
          <DialogDescription>
            {primeiraEtapa
              ? t("Entra em {etapa}. Documentos e contrato você anexa no card.").replace("{etapa}", primeiraEtapa.name)
              : t("Este funil não tem etapa aberta.")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="rapido-nome">{t("Nome do cliente")}</Label>
            <Input
              id="rapido-nome"
              autoFocus
              autoComplete="off"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                setExistente(null);
              }}
              data-testid="rapido-nome"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rapido-telefone">{t("Telefone (WhatsApp)")}</Label>
            <Input
              id="rapido-telefone"
              inputMode="tel"
              autoComplete="off"
              placeholder="(91) 98888-7777"
              value={telefone}
              onChange={(e) => {
                setTelefone(mascararTelefone(e.target.value));
                setExistente(null);
              }}
              aria-invalid={Boolean(erroDoTelefone)}
              data-testid="rapido-telefone"
            />
            {erroDoTelefone && <p className="text-xs text-destructive">{erroDoTelefone}</p>}
            {ehTeste && <p className="text-xs text-amber-600">{t("Cliente de teste: entra sem telefone e com a tag teste.")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rapido-documento">{t("CPF ou CNPJ")}</Label>
            <Input
              id="rapido-documento"
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              value={documento}
              onChange={(e) => setDocumento(mascararDocumento(e.target.value))}
              aria-invalid={Boolean(erroDoDocumento)}
              data-testid="rapido-documento"
            />
            {erroDoDocumento && <p className="text-xs text-destructive">{erroDoDocumento}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rapido-nascimento">{t("Data de nascimento")}</Label>
            <Input
              id="rapido-nascimento"
              type="date"
              value={nascimento}
              onChange={(e) => setNascimento(e.target.value)}
              data-testid="rapido-nascimento"
            />
          </div>

          {existente && (
            <div role="alert" className="rounded-md border border-amber-300 bg-amber-100 p-3 text-sm text-amber-950">
              <p className="font-medium">{t("Este cliente já está no funil.")}</p>
              <Button
                type="button"
                size="sm"
                className="mt-2 w-full"
                onClick={() => abrirNegocio(existente.id)}
                data-testid="rapido-abrir-existente"
              >
                {t("Abrir o negócio que já existe")}
              </Button>
            </div>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button type="submit" disabled={!pode || Boolean(existente)} className="w-full" data-testid="rapido-salvar">
              {salvando ? t("Salvando…") : t("Cadastrar cliente")}
            </Button>
            <button
              type="button"
              className="text-xs text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => {
                fechar(false);
                onCadastroCompleto();
              }}
            >
              {t("Cadastro completo (valor, etapa, tags)")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
