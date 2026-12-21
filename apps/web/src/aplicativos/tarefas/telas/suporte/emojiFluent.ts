// Os emojis da tela do WhatsApp como os Fluent Emoji 3D da Microsoft (21/12/2026, pedido do dono; licença MIT). Só a tela muda: o
// texto gravado e mandado continua com os caracteres Unicode. As imagens vêm do pacote npm @lobehub/fluent-emoji-3d pelo jsDelivr
// (nada no repositório: o hosting está no limite). No pacote cada arquivo é a sequência "totalmente qualificada" do Unicode, em
// hexadecimal minúsculo separado por "-" (com o fe0f onde a norma pede: 2764-fe0f, 1f441-fe0f-200d-1f5e8-fe0f; sem ele depois do
// tom de pele: 1f44d-1f3fd); as teclas são 31-fe0f-20e3; as bandeiras de região, 1f1e7-1f1f7; as de tag, 1f3f4-e0067_e0062_….

export const VERSAO_FLUENT = '1.1.0';
export const ENDERECO_FLUENT = 'https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@' + VERSAO_FLUENT + '/assets/';

export type PedacoComEmoji = string | { emoji: string; arquivo: string };

const TEM_EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}⃣]/u;
const PICTO = /^\p{Extended_Pictographic}$/u;
const JA_EMOJI = /^\p{Emoji_Presentation}$/u;
const TOM = /^\p{Emoji_Modifier}$/u;
const REGIAO = /^\p{Regional_Indicator}$/u;
const VS16 = 0xfe0f, ZWJ = 0x200d, VS15 = 0xfe0e, TECLA = 0x20e3;

const hex = (c: number) => c.toString(16);
const ehTag = (c: number) => c >= 0xe0020 && c <= 0xe007f;

/**
 * O nome do arquivo (sem ".webp") do grafema, ou null se não for emoji. Sem o fe0f, os símbolos que no texto saem como letra
 * (©, ®, ™, ‼, ↔, os dígitos) continuam texto; dos outros sem a forma de emoji, só os de U+2300 em diante (❤, ☺, ✔) viram emoji.
 */
export function arquivoDoEmoji(g: string): string | null {
  const cps = Array.from(g, c => c.codePointAt(0) as number);
  if (!cps.length || cps.includes(VS15)) return null;
  // a tecla: 1️⃣ #️⃣ *️⃣ (com ou sem o fe0f no meio)
  if (cps[cps.length - 1] === TECLA) {
    const base = cps[0];
    const ok = (cps.length === 2 || (cps.length === 3 && cps[1] === VS16)) && /^[0-9#*]$/.test(String.fromCodePoint(base));
    return ok ? hex(base) + '-fe0f-' + hex(TECLA) : null;
  }
  // a bandeira de país: duas letras de região
  if (REGIAO.test(String.fromCodePoint(cps[0]))) {
    return cps.length === 2 && REGIAO.test(String.fromCodePoint(cps[1])) ? cps.map(hex).join('-') : null;
  }
  // a bandeira de tag (Inglaterra, Escócia, País de Gales): 1f3f4 + as letras em tag + o fim (e007f, que não entra no nome)
  if (cps[0] === 0x1f3f4 && cps.length > 2 && cps.slice(1).every(ehTag)) {
    return hex(cps[0]) + '-' + cps.slice(1).filter(c => c !== 0xe007f).map(hex).join('_');
  }
  // o resto: partes ligadas por ZWJ, cada uma um pictograma com o fe0f e/ou o tom de pele
  const nome: string[] = [];
  let partes = 0;
  for (let i = 0; i < cps.length;) {
    const c = cps[i], s = String.fromCodePoint(c);
    if (!PICTO.test(s)) return null;
    let j = i + 1, comFe0f = false, tom = 0;
    if (cps[j] === VS16) { comFe0f = true; j++; }
    if (j < cps.length && TOM.test(String.fromCodePoint(cps[j]))) { tom = cps[j]; j++; }
    if (cps[j] === VS16) { comFe0f = true; j++; }
    const sozinho = cps.length === 1 + (comFe0f ? 1 : 0);
    if (sozinho && !comFe0f && !JA_EMOJI.test(s) && c < 0x2300) return null;
    if (nome.length) nome.push(hex(ZWJ));
    nome.push(hex(c));
    if (tom) nome.push(hex(tom));
    else if (!JA_EMOJI.test(s)) nome.push(hex(VS16));
    partes++;
    if (j < cps.length) {
      if (cps[j] !== ZWJ) return null;
      j++;
    }
    i = j;
  }
  return partes ? nome.join('-') : null;
}

let separador: Intl.Segmenter | null = null;
/** o texto em pedaços: o texto solto e cada emoji com o nome do arquivo */
export function emojisDoTexto(texto: string): PedacoComEmoji[] {
  if (!texto || !TEM_EMOJI.test(texto)) return texto ? [texto] : [];
  separador ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const saida: PedacoComEmoji[] = [];
  let solto = '';
  for (const { segment } of separador.segment(texto)) {
    const arquivo = TEM_EMOJI.test(segment) ? arquivoDoEmoji(segment) : null;
    if (!arquivo) { solto += segment; continue; }
    if (solto) { saida.push(solto); solto = ''; }
    saida.push({ emoji: segment, arquivo });
  }
  if (solto) saida.push(solto);
  return saida;
}

/** quantos emojis há quando o texto é só emoji (e espaço); 0 se tem outra coisa: 1 a 3 saem maiores, como no WhatsApp */
export function soEmojis(texto: string): number {
  let n = 0;
  for (const p of emojisDoTexto(texto)) {
    if (typeof p !== 'string') n++;
    else if (p.trim()) return 0;
  }
  return n;
}

export const enderecoDoEmoji = (arquivo: string) => ENDERECO_FLUENT + arquivo + '.webp';
