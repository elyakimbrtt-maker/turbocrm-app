/**
 * TurboCRM: de que moto o CLIENTE está falando — sem IA, sem custo e sem a
 * mensagem sair do CRM. O nome devolvido é sempre o mesmo para o mesmo modelo,
 * porque é por ele que a Carteira filtra ("quem queria uma Biz?").
 *
 * Na dúvida, não lê: "fazer" é verbo e só vale com número ou marca, e mensagem
 * que fala da moto que a pessoa JÁ TEM ("dou minha Biz de entrada") não é
 * interesse.
 */
const MODELOS: ReadonlyArray<readonly [string, RegExp]> = [
  ["CG 160 Titan", /\b(cg ?)?(1[256]\d ?)?titan( ?1[256]\d)?\b/g],
  ["CG 160 Fan", /\b(cg ?)?(1[256]\d ?)?fan( ?1[256]\d)?\b/g],
  ["CG 160 Start", /\b(cg ?)?(1[256]\d ?)?start( ?1[256]\d)?\b/g],
  ["CG 160 Cargo", /\bcg ?(1[256]\d ?)?cargo\b/g],
  ["CG 160", /\bcg( ?1[256]\d)?\b/g],
  ["Biz", /\bbiz( ?1[012]\d)?i?\b|\bbis ?1[012]\d\b/g],
  ["Pop 110i", /\bpop( ?1[01]0)?i?\b/g],
  ["Bros 160", /\b(nxr ?)?(1[56]0 ?)?bro(s|z|ss)( ?1[56]0)?\b|\bnxr( ?1[56]0)?\b/g],
  ["XRE 190", /\bxre ?190\b/g],
  ["XRE 300", /\bxre( ?300)?\b/g],
  ["Sahara 300", /\bsahara( ?300)?\b/g],
  ["CB Twister", /\b(cb ?(250|300) ?f? ?)?twister( ?(250|300))?\b|\bcb ?(250|300) ?f?\b/g],
  ["CB 500", /\bcb ?500 ?[fxr]?\b/g],
  ["Hornet", /\bhornet\b/g],
  ["PCX", /\bpcx( ?1[56]0)?\b/g],
  ["Elite 125", /\b(honda elite|elite ?125)\b/g],
  ["ADV", /\badv ?1[56]0\b/g],
  ["Fazer FZ25", /\b(yamaha )?(fazer ?250|fz ?25|fazer fz ?25)\b/g],
  ["Fazer FZ15", /\b(yamaha )?(fazer ?150|fz ?15|fazer fz ?15)\b/g],
  ["Fazer", /\b(yamaha|moto|uma) fazer\b|\bfazer (da )?yamaha\b/g],
  ["Factor", /\b(ybr ?)?(1[25]\d ?)?factor( ?1[25]\d)?\b|\bybr\b/g],
  ["Crosser 150", /\b(xtz ?)?crosser( ?150)?\b/g],
  ["Lander 250", /\b(xtz ?)?lander( ?250)?\b/g],
  ["Ténéré 250", /\btenere( ?250)?\b/g],
  ["NMax", /\bn ?-?max( ?160)?\b/g],
  ["Fluo", /\bfluo( ?125)?\b/g],
  ["Neo", /\b(yamaha neo|neo ?125)\b/g],
  ["R3", /\b(yzf ?-?)?r ?3\b/g],
  ["R15", /\b(yzf ?-?)?r ?15\b/g],
  ["MT-03", /\bmt ?-?0?3\b/g],
  ["MT-07", /\bmt ?-?0?7\b/g],
  ["MT-09", /\bmt ?-?0?9\b/g],
  ["Dominar", /\bdominar\b/g],
  ["Pulsar", /\bpulsar\b/g],
  ["Haojue DK", /\bdk ?1[56]0\b/g],
  ["Haojue DR", /\bdr ?160\b/g],
  ["Ninja", /\bninja\b/g],
  ["Himalayan", /\bhimalayan?\b/g],
  ["Shineray", /\bshineray\b/g],
  ["Avelloz", /\bavelloz\b/g],
];

export const MODELOS_CONHECIDOS: readonly string[] = MODELOS.map(([nome]) => nome);
/** Mais que isto deixa de ser interesse e vira lista. */
const MAXIMO_POR_CLIENTE = 3;

const FALA_DA_PROPRIA_MOTO = /\b(tenho|tinha) (uma?|a|1)\b|\b(minha|vendo|vender|troco|trocar|dou)\b/;

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Os modelos citados, na ordem em que aparecem. */
export function lerModelos(texto: string): string[] {
  // A frase, e não a mensagem: "quero uma Bros. Dou minha Biz de entrada" tem as duas coisas.
  const achados: string[] = [];
  for (const frase of texto.split(/[.!?;\n]+/)) {
    let resto = semAcento(frase);
    if (FALA_DA_PROPRIA_MOTO.test(resto)) continue;
    const daFrase: Array<[number, string]> = [];
    for (const [nome, padrao] of MODELOS) {
      // Some com o que já foi lido, sem mudar posições: "cg titan" não vira também "CG 160".
      resto = resto.replace(padrao, (trecho, ...args) => {
        const posicao = args.find((a): a is number => typeof a === "number") ?? 0;
        daFrase.push([posicao, nome]);
        return "_".repeat(trecho.length);
      });
    }
    achados.push(...daFrase.sort((a, b) => a[0] - b[0]).map(([, nome]) => nome));
  }
  return [...new Set(achados)].slice(0, MAXIMO_POR_CLIENTE);
}

export function separarModelos(valor: unknown): string[] {
  return typeof valor === "string"
    ? valor
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean)
    : [];
}

/** O que já havia vem primeiro; modelo novo entra enquanto couber. */
export function juntarModelos(atual: unknown, novos: readonly string[]): string {
  const antes = separarModelos(atual);
  const chaves = new Set(antes.map((m) => m.toLowerCase()));
  const inteiros = novos.filter((m) => !chaves.has(m.toLowerCase()));
  return [...antes, ...inteiros.slice(0, Math.max(0, MAXIMO_POR_CLIENTE - antes.length))].join(", ");
}
