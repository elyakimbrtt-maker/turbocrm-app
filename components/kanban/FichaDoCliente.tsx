"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { isValidCpf } from "@/lib/legal/perfil-do-pais";
import { mascararDocumento, mascararTelefone } from "@/lib/turbocrm/documento";
import { MODELOS_CONHECIDOS } from "@/lib/turbocrm/modelo-de-interesse";
import { Plus } from "@/lib/ui/icons";

interface ContatoDaFicha {
  id: string;
  name: string | null;
  phone_number: string | null;
  birthdate: string | null;
  cpf_available?: boolean;
  custom_fields?: Record<string, unknown>;
}

interface PessoaDoNegocio {
  contact_id: string;
  name: string | null;
  papel: string | null;
}

const PREFIXO_DO_PAPEL = "CPF financiamento";
const PARENTESCOS = ["Mãe", "Pai", "Cônjuge", "Irmã(o)", "Filha(o)", "Tia(o)", "Avó(ô)", "Outro"];

function campoDeTexto(c: ContatoDaFicha, chave: string): string {
  const v = c.custom_fields?.[chave];
  return typeof v === "string" ? v : "";
}

/** "+5591988887777" → "(91) 98888-7777"; outro país fica como veio. */
function telefoneDaTela(e164: string | null): string {
  if (!e164) return "";
  return e164.startsWith("+55") ? mascararTelefone(e164.slice(3)) : e164;
}

/**
 * TurboCRM: o que a venda de moto precisa do cliente, no topo do card — nome,
 * telefone, CPF e nascimento (campanha de aniversário) — e os CPFs de quem pode
 * financiar no lugar dele (mãe, cônjuge…), cada um como contato próprio ligado ao
 * negócio. O CPF é gravado cifrado pelo contato; quem não é gerente não o lê de
 * volta (regra LGPD da casa), só vê que está cadastrado.
 */
export function FichaDoCliente({ contactId, leadId }: { contactId: string | null; leadId: string }) {
  const t = useT();
  const qc = useQueryClient();
  const contato = useQuery({
    queryKey: ["ficha-do-cliente", contactId],
    enabled: Boolean(contactId),
    queryFn: async () => (await apiClient.get<{ data: ContatoDaFicha }>(`/api/v1/contacts/${contactId}`)).data,
  });
  const pessoas = useQuery({
    queryKey: ["contatos-relacionados", leadId],
    queryFn: async () =>
      (await apiClient.get<{ data: PessoaDoNegocio[] }>(`/api/v1/leads/${leadId}/contatos-relacionados`)).data,
  });

  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cpf, setCpf] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [moto, setMoto] = useState("");
  const [credito, setCredito] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!contato.data) return;
    setNome(contato.data.name ?? "");
    setTelefone(telefoneDaTela(contato.data.phone_number));
    setNascimento(contato.data.birthdate ?? "");
    setMoto(campoDeTexto(contato.data, "moto_interesse"));
    setCredito(campoDeTexto(contato.data, "situacao_credito"));
    setCpf("");
  }, [contato.data]);

  const [novoAberto, setNovoAberto] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoParentesco, setNovoParentesco] = useState(PARENTESCOS[0]!);
  const [novoCpf, setNovoCpf] = useState("");
  const [adicionando, setAdicionando] = useState(false);

  if (!contactId) {
    return <p className="py-3 text-sm text-text-muted">{t("Este negócio ainda não tem cliente ligado.")}</p>;
  }

  const digitosDoCpf = cpf.replace(/\D/g, "");
  const cpfInvalido = digitosDoCpf.length > 0 && !isValidCpf(digitosDoCpf);
  const digitosDoTelefone = telefone.replace(/\D/g, "");
  const original = contato.data;
  const mudou =
    !!original &&
    (nome.trim() !== (original.name ?? "") ||
      telefone !== telefoneDaTela(original.phone_number) ||
      nascimento !== (original.birthdate ?? "") ||
      moto.trim() !== campoDeTexto(original, "moto_interesse") ||
      credito !== campoDeTexto(original, "situacao_credito") ||
      digitosDoCpf.length > 0);

  async function salvar() {
    if (!original || cpfInvalido) return;
    const patch: Record<string, unknown> = {};
    if (nome.trim() && nome.trim() !== (original.name ?? "")) patch.name = nome.trim();
    if (telefone !== telefoneDaTela(original.phone_number) && digitosDoTelefone.length >= 10) {
      patch.phone_number = `+55${digitosDoTelefone}`;
    }
    if (nascimento !== (original.birthdate ?? "")) patch.birthdate = nascimento || null;
    if (digitosDoCpf.length === 11) patch.cpf = digitosDoCpf;
    if (
      moto.trim() !== campoDeTexto(original, "moto_interesse") ||
      credito !== campoDeTexto(original, "situacao_credito")
    ) {
      patch.custom_fields = { ...original.custom_fields, moto_interesse: moto.trim(), situacao_credito: credito };
    }
    if (Object.keys(patch).length === 0) return;
    setSalvando(true);
    try {
      await apiClient.patch(`/api/v1/contacts/${contactId}`, patch);
      toast.success(t("Dados do cliente salvos"));
      await qc.invalidateQueries({ queryKey: ["ficha-do-cliente", contactId] });
      await qc.invalidateQueries({ queryKey: ["board"] });
    } catch (err) {
      showApiError(err);
    } finally {
      setSalvando(false);
    }
  }

  const novoCpfDigitos = novoCpf.replace(/\D/g, "");
  const novoValido = novoNome.trim().length >= 2 && isValidCpf(novoCpfDigitos);

  async function adicionarCpf() {
    if (!novoValido) return;
    setAdicionando(true);
    try {
      let id: string;
      try {
        const r = await apiClient.post<{ data: { id: string } }>("/api/v1/contacts", {
          name: novoNome.trim(),
          cpf: novoCpfDigitos,
          source: "manual",
        });
        id = r.data.id;
      } catch (err) {
        // O CPF já é de um contato da casa: liga esse mesmo contato.
        const existente = err instanceof ApiError && err.code === "contact_exists" ? err.details?.contact_id : null;
        if (typeof existente !== "string") throw err;
        id = existente;
      }
      await apiClient.post(`/api/v1/leads/${leadId}/contatos-relacionados`, {
        contact_id: id,
        papel: `${PREFIXO_DO_PAPEL} — ${novoParentesco}`,
      });
      toast.success(t("CPF adicionado ao negócio"));
      setNovoNome("");
      setNovoCpf("");
      setNovoAberto(false);
      await qc.invalidateQueries({ queryKey: ["contatos-relacionados", leadId] });
    } catch (err) {
      showApiError(err);
    } finally {
      setAdicionando(false);
    }
  }

  const cpfsExtras = (pessoas.data ?? []).filter((p) => p.papel?.startsWith(PREFIXO_DO_PAPEL));

  return (
    <div className="space-y-4 py-3" data-testid="ficha-do-cliente">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 space-y-1">
          <Label htmlFor="ficha-nome" className="text-xs">{t("Nome do cliente")}</Label>
          <Input id="ficha-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ficha-telefone" className="text-xs">{t("Telefone (WhatsApp)")}</Label>
          <Input
            id="ficha-telefone"
            inputMode="tel"
            value={telefone}
            onChange={(e) => setTelefone(mascararTelefone(e.target.value))}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ficha-nascimento" className="text-xs">{t("Data de nascimento")}</Label>
          <Input id="ficha-nascimento" type="date" value={nascimento} onChange={(e) => setNascimento(e.target.value)} />
        </div>
        <div className="col-span-2 space-y-1">
          <Label htmlFor="ficha-cpf" className="text-xs">
            {t("CPF")}
            {original?.cpf_available && (
              <span className="ml-2 font-normal text-emerald-600">{t("cadastrado ✓")}</span>
            )}
          </Label>
          <Input
            id="ficha-cpf"
            inputMode="numeric"
            placeholder={original?.cpf_available ? t("Digite só para trocar") : "000.000.000-00"}
            value={cpf}
            onChange={(e) => setCpf(mascararDocumento(e.target.value).slice(0, 14))}
            aria-invalid={cpfInvalido}
          />
          {cpfInvalido && digitosDoCpf.length >= 11 && <p className="text-xs text-destructive">{t("CPF inválido")}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="ficha-moto" className="text-xs">{t("Moto de interesse")}</Label>
          <Input
            id="ficha-moto"
            list="ficha-modelos"
            value={moto}
            maxLength={120}
            onChange={(e) => setMoto(e.target.value)}
            placeholder={t("Ex.: Biz")}
          />
          <datalist id="ficha-modelos">
            {MODELOS_CONHECIDOS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1">
          <Label htmlFor="ficha-credito" className="text-xs">{t("Situação do crédito")}</Label>
          <select
            id="ficha-credito"
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
            value={credito}
            onChange={(e) => setCredito(e.target.value)}
          >
            <option value="">{t("Não consultado")}</option>
            <option value="aprovado">{t("Aprovado")}</option>
            <option value="negativado">{t("Negativado")}</option>
          </select>
        </div>
      </div>
      {mudou && (
        <Button size="sm" className="w-full" disabled={salvando || cpfInvalido} onClick={() => void salvar()}>
          {salvando ? t("Salvando…") : t("Salvar dados do cliente")}
        </Button>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-text-muted">{t("Outros CPFs para financiamento")}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={() => setNovoAberto((v) => !v)}
            aria-label={t("Adicionar CPF")}
            data-testid="ficha-adicionar-cpf"
          >
            <Plus size={16} />
          </Button>
        </div>
        {cpfsExtras.length === 0 && !novoAberto && (
          <p className="text-xs text-text-muted">{t("Nenhum. Use o + quando o financiamento for no CPF de outra pessoa.")}</p>
        )}
        {cpfsExtras.map((p) => (
          <div key={p.contact_id} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
            <span className="font-medium">{p.name ?? t("Sem nome")}</span>
            <span className="text-xs text-text-muted">{p.papel?.slice(PREFIXO_DO_PAPEL.length + 3)}</span>
          </div>
        ))}
        {novoAberto && (
          <div className="space-y-2 rounded-md border border-border p-3">
            <Input placeholder={t("Nome")} value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <select
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
                value={novoParentesco}
                onChange={(e) => setNovoParentesco(e.target.value)}
                aria-label={t("Parentesco")}
              >
                {PARENTESCOS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <Input
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={novoCpf}
                onChange={(e) => setNovoCpf(mascararDocumento(e.target.value).slice(0, 14))}
              />
            </div>
            {novoCpfDigitos.length === 11 && !isValidCpf(novoCpfDigitos) && (
              <p className="text-xs text-destructive">{t("CPF inválido")}</p>
            )}
            <Button size="sm" className="w-full" disabled={!novoValido || adicionando} onClick={() => void adicionarCpf()}>
              {adicionando ? t("Salvando…") : t("Adicionar CPF")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
