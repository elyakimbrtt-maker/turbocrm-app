import { isValidCpf } from "@/lib/legal/perfil-do-pais";

/** O mod-11 da Receita Federal para CNPJ (pesos 5..2,9..2 e 6..2,9..2). */
export function isValidCnpj(raw: string): boolean {
  const s = raw.replace(/\D/g, "");
  if (!/^\d{14}$/.test(s) || /^(\d)\1{13}$/.test(s)) return false;
  const digito = (base: string) => {
    let soma = 0;
    let peso = base.length - 7;
    for (const c of base) {
      soma += parseInt(c, 10) * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(s.slice(0, 12));
  const d2 = digito(s.slice(0, 12) + d1);
  return s.endsWith(`${d1}${d2}`);
}

export type Documento =
  | { tipo: "vazio" }
  | { tipo: "cpf" | "cnpj"; digitos: string }
  | { tipo: "invalido"; motivo: string };

/** CPF (11 dígitos) ou CNPJ (14), conferidos pelo dígito verificador. */
export function lerDocumento(raw: string): Documento {
  const d = raw.replace(/\D/g, "");
  if (d.length === 0) return { tipo: "vazio" };
  if (d.length === 11) return isValidCpf(d) ? { tipo: "cpf", digitos: d } : { tipo: "invalido", motivo: "CPF inválido" };
  if (d.length === 14) return isValidCnpj(d) ? { tipo: "cnpj", digitos: d } : { tipo: "invalido", motivo: "CNPJ inválido" };
  return { tipo: "invalido", motivo: "Digite os 11 números do CPF ou os 14 do CNPJ" };
}

/** Máscara enquanto digita: 000.000.000-00 até 11 dígitos, 00.000.000/0000-00 acima. */
export function mascararDocumento(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  }
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

/** Máscara do telefone brasileiro: (91) 98888-7777 / (91) 3222-1111. */
export function mascararTelefone(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
