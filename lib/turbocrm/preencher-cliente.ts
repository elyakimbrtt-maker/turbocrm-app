/**
 * TurboCRM: grava no CONTATO (e no card aberto) o que o cliente escreveu na
 * conversa — CPF, nascimento e moto de interesse. Serve à mensagem que chega e à
 * leitura das conversas antigas. Nunca sobrescreve o que já foi preenchido.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { camposCpfParaGravar, normalizeCpf } from "@/lib/contacts/cpf";

import { lerFicha, type FichaLida } from "./ficha-do-cliente";
import { juntarModelos, lerModelos } from "./modelo-de-interesse";

export interface DadosLidos extends FichaLida {
  modelos: string[];
}

export function lerDados(texto: string): DadosLidos {
  return { ...lerFicha(texto), modelos: lerModelos(texto) };
}

export function temDados(d: DadosLidos): boolean {
  return Boolean(d.cpf || d.data_nascimento || d.modelos.length > 0);
}

const vazio = (v: unknown) => v === undefined || v === null || v === "";

/** Devolve se algo mudou. Erro de banco vira exceção: quem chama decide o que fazer. */
export async function preencherCliente(
  admin: SupabaseClient,
  orgId: string,
  contactId: string,
  lidos: DadosLidos,
): Promise<boolean> {
  const { data: contato, error } = await admin
    .from("contacts")
    .select("id, birthdate, cpf_hash, custom_fields, is_anonymized")
    .eq("id", contactId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!contato || contato.is_anonymized) return false;

  const campos = (contato.custom_fields ?? {}) as Record<string, unknown>;
  const modeloAntes = typeof campos.moto_interesse === "string" ? campos.moto_interesse : "";
  const modelo = juntarModelos(modeloAntes, lidos.modelos);

  const patch: Record<string, unknown> = {};
  if (lidos.data_nascimento && !contato.birthdate) patch.birthdate = lidos.data_nascimento;
  if (modelo !== modeloAntes) patch.custom_fields = { ...campos, moto_interesse: modelo };
  const doCpf =
    lidos.cpf && !contato.cpf_hash ? await camposCpfParaGravar(admin, normalizeCpf(lidos.cpf)) : {};

  const gravar = (linha: Record<string, unknown>) =>
    admin.from("contacts").update(linha).eq("id", contactId).eq("organization_id", orgId);
  let mudou = false;
  if (Object.keys(patch).length > 0 || Object.keys(doCpf).length > 0) {
    let { error: erro } = await gravar({ ...patch, ...doCpf });
    // O CPF já é de outro contato da loja: o resto da ficha entra assim mesmo.
    if (erro?.code === "23505" && Object.keys(patch).length > 0) ({ error: erro } = await gravar(patch));
    if (erro && erro.code !== "23505") throw new Error(erro.message);
    mudou = !erro;
  }

  // A moto chega ao card pelo banco (gatilho da migration 9911).
  if (!lidos.cpf && !lidos.data_nascimento) return mudou;
  const noCard = { cpf: lidos.cpf, data_nascimento: lidos.data_nascimento };
  return (await preencherCards(admin, orgId, contactId, noCard)) || mudou;
}

/** Só funis que declaram o campo, e só onde ele está vazio. */
async function preencherCards(
  admin: SupabaseClient,
  orgId: string,
  contactId: string,
  valores: Record<string, string | undefined>,
): Promise<boolean> {
  const { data: leads, error } = await admin
    .from("crm_leads")
    .select("id, pipeline_id, custom_fields")
    .eq("organization_id", orgId)
    .eq("contact_id", contactId)
    .eq("status", "open");
  if (error) throw new Error(error.message);
  if (!leads?.length) return false;

  const { data: funis, error: erroDosFunis } = await admin
    .from("crm_pipelines")
    .select("id, settings")
    .eq("organization_id", orgId)
    .in("id", [...new Set(leads.map((l) => l.pipeline_id))]);
  if (erroDosFunis) throw new Error(erroDosFunis.message);
  const declarados = new Map(
    (funis ?? []).map((f) => [
      f.id,
      new Set(((f.settings as { fields?: { key?: string }[] } | null)?.fields ?? []).map((c) => c.key)),
    ]),
  );

  let mudou = false;
  for (const lead of leads) {
    const atuais = (lead.custom_fields ?? {}) as Record<string, unknown>;
    const novos = Object.fromEntries(
      Object.entries(valores).filter(
        ([chave, valor]) =>
          valor && vazio(atuais[chave]) && declarados.get(lead.pipeline_id)?.has(chave),
      ),
    );
    if (Object.keys(novos).length === 0) continue;
    const { error: erro } = await admin
      .from("crm_leads")
      .update({ custom_fields: { ...atuais, ...novos } })
      .eq("id", lead.id)
      .eq("organization_id", orgId);
    if (erro) throw new Error(erro.message);
    mudou = true;
  }
  return mudou;
}
