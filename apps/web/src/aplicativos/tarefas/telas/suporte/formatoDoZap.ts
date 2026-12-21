// A formatação do WhatsApp nas mensagens da tela (19/12/2026, o dono no print: o itálico saía cru, "_(notas, impostos,
// certidões)_"): _itálico_, *negrito*, ~riscado~ e ```monoespaçado```, como o WhatsApp lê. O marcador abre depois do começo,
// de espaço, pontuação, aspas, parênteses ou emoji (nunca colado a letra ou número) e com o texto colado nele; fecha com o texto
// colado antes e sem letra ou número logo depois. Um dentro do outro vale ("_digite *menu* para voltar_"). Assim e-mail,
// snake_case, conta (2*3*4) e o que está dentro de link não mudam. Os links (http/https) viram pedaços próprios.

export type PedacoDoZap =
  | string
  | { tipo: 'negrito' | 'italico' | 'riscado'; filhos: PedacoDoZap[] }
  | { tipo: 'mono'; texto: string }
  | { tipo: 'link'; url: string };

const MARCAS: Record<string, 'negrito' | 'italico' | 'riscado'> = { '*': 'negrito', _: 'italico', '~': 'riscado' };
const LETRA = /[\p{L}\p{N}]/u;
const LINK = /https?:\/\/[^\s]+/g;
/** o que cola no fim do link sem ser dele: a pontuação da frase e os marcadores */
const FIM_DO_LINK = /[*_~.,;:!?"'”’]+$/;

const ehLetra = (c: string | undefined) => !!c && LETRA.test(c);
const ehEspaco = (c: string | undefined) => !c || /\s/.test(c);

/** os links do texto, [início, fim) */
function linksDe(texto: string): [number, number][] {
  const r: [number, number][] = [];
  for (const m of texto.matchAll(LINK)) {
    let u = m[0];
    // o parêntese de fora sai; o do próprio link (wiki/Algo_(x)) fica
    for (let antes = ''; antes !== u;) { antes = u; u = u.replace(FIM_DO_LINK, ''); if (u.endsWith(')') && !u.includes('(')) u = u.slice(0, -1); }
    if (u.length > 'https://'.length) r.push([m.index, m.index + u.length]);
  }
  return r;
}

/** os endereços dos links do texto, já sem a pontuação e os marcadores do fim (19/12/2026: os de "Mídia, links e docs") */
export function linksDoTexto(texto: string): string[] {
  return linksDe(texto).map(([a, b]) => texto.slice(a, b));
}

/** O texto da mensagem em pedaços: o texto solto, os formatados (com os pedaços de dentro) e os links. */
export function formatoDoZap(texto: string): PedacoDoZap[] {
  const links = linksDe(texto);
  const noLink = (i: number) => links.some(([a, b]) => i >= a && i < b);
  /** o texto solto de [a, b), com os links separados */
  function soltos(a: number, b: number, saida: PedacoDoZap[]) {
    let i = a;
    for (const [x, y] of links) {
      if (y <= a || x >= b) continue;
      if (x > i) saida.push(texto.slice(i, x));
      saida.push({ tipo: 'link', url: texto.slice(x, y) });
      i = y;
    }
    if (i < b) saida.push(texto.slice(i, b));
  }
  /** onde fecha o marcador aberto em i (-1 = não fecha): na mesma linha, antes de b */
  function fecha(i: number, b: number): number {
    const c = texto[i];
    for (let j = i + 2; j < b; j++) {
      if (texto[j] === '\n') return -1;
      if (texto[j] === c && !noLink(j) && !ehEspaco(texto[j - 1]) && !ehLetra(texto[j + 1])) return j;
    }
    return -1;
  }
  function ler(a: number, b: number): PedacoDoZap[] {
    const saida: PedacoDoZap[] = [];
    let solto = a;
    for (let i = a; i < b; i++) {
      if (noLink(i)) continue;
      // o monoespaçado: tudo dentro fica como está (pode ter mais de uma linha)
      if (texto.startsWith('```', i)) {
        const j = texto.indexOf('```', i + 3);
        if (j > i + 3 && j + 3 <= b) {
          soltos(solto, i, saida);
          saida.push({ tipo: 'mono', texto: texto.slice(i + 3, j) });
          i = j + 2; solto = j + 3;
          continue;
        }
      }
      const tipo = MARCAS[texto[i]];
      if (!tipo || ehLetra(texto[i - 1]) || ehEspaco(texto[i + 1]) || texto[i + 1] === texto[i]) continue;
      const j = fecha(i, b);
      if (j < 0) continue;
      soltos(solto, i, saida);
      saida.push({ tipo, filhos: ler(i + 1, j) });
      i = j; solto = j + 1;
    }
    soltos(solto, b, saida);
    return saida;
  }
  return ler(0, texto.length);
}

/**
 * O começo que o robô põe no texto do arquivo (o nome, o tipo): a tela e a busca mostram só o que vem depois. 19/12/2026: o
 * nome com parênteses ("Boleto (1).pdf") vai até o ")" que fecha o prefixo (antes do ": " ou do fim da linha), sem sobra.
 */
const PREFIXO_DE_ARQUIVO = /^(\(arquivo [^\n]+\)|mandou um[a]? [^:(\n]+(\(.*?\)(?=: |\n|$))?(: )?|📎 [^\n]+\n?|🎤 Áudio|Figurinha)/;
export const semPrefixoDeArquivo = (texto: string): string => texto.replace(PREFIXO_DE_ARQUIVO, '');
