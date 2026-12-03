/**
 * TurboCRM: lê CPF e data de nascimento que o CLIENTE escreveu na conversa —
 * sem IA, sem custo e sem o dado sair do CRM. É a resposta à ficha da análise
 * de crédito (`/dados`): "CPF: …", "Data de nascimento: …".
 *
 * Na dúvida, não lê: dois CPFs diferentes na mesma mensagem (a família inteira)
 * ou duas datas candidatas viram nada, e o consultor preenche à mão.
 */
export interface FichaLida {
  cpf?: string;
  /** ISO `AAAA-MM-DD`, pronto para o campo `date` do card. */
  data_nascimento?: string;
}

const LINHA_DE_TELEFONE = /tel|fone|cel|whats|zap|contato|n[uú]mero/i;

export function cpfValido(digitos: string): boolean {
  if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(digitos[i]) * (n + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return dv(9) === Number(digitos[9]) && dv(10) === Number(digitos[10]);
}

function formatarCpf(d: string): string {
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function cpfsDaLinha(linha: string): string[] {
  const achados: string[] = [];
  for (const m of linha.matchAll(/(?<!\d)(\d{3})\.?\s?(\d{3})\.?\s?(\d{3})\s?-?\s?(\d{2})(?!\d)/g)) {
    const digitos = `${m[1]}${m[2]}${m[3]}${m[4]}`;
    if (!cpfValido(digitos)) continue;
    const formatado = /[.-]/.test(m[0]);
    // 11 dígitos crus numa linha de telefone é telefone, mesmo que o dígito verificador bata.
    if (!formatado && !/cpf/i.test(linha) && LINHA_DE_TELEFONE.test(linha)) continue;
    achados.push(digitos);
  }
  return achados;
}

function dataDaLinha(linha: string, hoje: Date): string[] {
  const achadas: string[] = [];
  for (const m of linha.matchAll(/(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/g)) {
    const dia = Number(m[1]);
    const mes = Number(m[2]);
    let ano = Number(m[3]);
    if (m[3]!.length === 2) ano += ano > hoje.getFullYear() % 100 ? 1900 : 2000;
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    if (data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) continue;
    const idade = (hoje.getTime() - data.getTime()) / (365.25 * 24 * 3600 * 1000);
    if (idade < 16 || idade > 100) continue;
    achadas.push(`${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`);
  }
  return achadas;
}

export function lerFicha(texto: string, hoje: Date = new Date()): FichaLida {
  const linhas = texto.split(/\r?\n/);
  const cpfs = new Set(linhas.flatMap(cpfsDaLinha));
  // Data só com rótulo de nascimento, ou na mesma mensagem de um CPF (a ficha
  // respondida); uma data solta é mais provável que seja o dia da visita.
  const rotuladas = new Set(linhas.filter((l) => /nasc/i.test(l)).flatMap((l) => dataDaLinha(l, hoje)));
  const datas = rotuladas.size > 0 ? rotuladas : cpfs.size > 0 ? new Set(linhas.flatMap((l) => dataDaLinha(l, hoje))) : new Set<string>();

  const ficha: FichaLida = {};
  if (cpfs.size === 1) ficha.cpf = formatarCpf([...cpfs][0]!);
  if (datas.size === 1) ficha.data_nascimento = [...datas][0]!;
  return ficha;
}
