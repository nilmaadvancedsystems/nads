// O que tem dentro de um .zip, para a prévia (28/12/2026: "nao tem como ver a previa do .zip?"): lê só o índice do fim do arquivo e
// abre cada documento quando a pessoa toca nele. Sem biblioteca: o DecompressionStream do navegador.
import { ehRarPorDentro, listaDoRar, type PegarLeitor } from './rar';
import { mimeDoArquivo } from './regras';

export interface ArquivoDoZip {
  /** a posição no .zip */
  id: string; nome: string; /** a pasta dentro do .zip; '' na raiz */ pasta: string; /** em bytes, já aberto */ tamanho: number;
  /** o arquivo; lança erro quando não dá para abrir (com senha, ou estragado) */
  abrir: () => Promise<Blob>;
}

/** acima disso não abre na tela (o celular não aguenta): só baixando */
const MAIOR_NA_TELA = 80 * 1024 * 1024;
// o .zip antigo do Windows grava os nomes na página 850
const CP850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';
const SOBRA = /(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i;

export const ehCompactado = (nome: string) => /\.(zip|rar)$/i.test(nome);

function lerNome(b: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch { return [...b].map(c => (c < 128 ? String.fromCharCode(c) : CP850[c - 128])).join(''); }
}

/** A lista do que tem dentro, na ordem das pastas e dos nomes; null quando não é um .zip que dê para ler. */
export async function dentroDoZip(zip: Blob): Promise<ArquivoDoZip[] | null> {
  const buf = await zip.arrayBuffer();
  const v = new DataView(buf), b = new Uint8Array(buf);
  let fim = buf.byteLength - 22;
  const limite = Math.max(0, fim - 65535);
  while (fim >= limite && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < limite) return null;
  const total = v.getUint16(fim + 10, true);
  let j = v.getUint32(fim + 16, true);
  const lista: ArquivoDoZip[] = [];
  for (let n = 0; n < total; n++) {
    if (j + 46 > buf.byteLength || v.getUint32(j, true) !== 0x02014b50) return null;
    const senha = (v.getUint16(j + 8, true) & 1) === 1, metodo = v.getUint16(j + 10, true);
    const guardado = v.getUint32(j + 20, true), tamanho = v.getUint32(j + 24, true), tamNome = v.getUint16(j + 28, true), local = v.getUint32(j + 42, true);
    const caminho = lerNome(b.subarray(j + 46, j + 46 + tamNome)).replace(/\\/g, '/');
    j += 46 + tamNome + v.getUint16(j + 30, true) + v.getUint16(j + 32, true);
    if (caminho.endsWith('/') || SOBRA.test(caminho)) continue;
    const barra = caminho.lastIndexOf('/');
    const nome = caminho.slice(barra + 1);
    lista.push({
      id: String(n), nome, pasta: caminho.slice(0, Math.max(0, barra)), tamanho,
      abrir: async () => {
        if (senha) throw new Error('Este arquivo tem senha. Baixe o .zip para abrir.');
        if (tamanho > MAIOR_NA_TELA) throw new Error('Este arquivo é grande demais para abrir aqui. Baixe o .zip.');
        if ((metodo !== 0 && metodo !== 8) || local + 30 > buf.byteLength || v.getUint32(local, true) !== 0x04034b50) throw new Error('Não deu para abrir este arquivo. Baixe o .zip.');
        const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const dados = b.slice(ini, ini + guardado);
        const tipo = mimeDoArquivo(nome);
        if (metodo === 0) return new Blob([dados], { type: tipo });
        try {
          const aberto = await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
          return new Blob([aberto], { type: tipo });
        } catch { throw new Error('Não deu para abrir este arquivo. Baixe o .zip.'); }
      },
    });
  }
  return emOrdem(lista);
}

const emOrdem = <T extends ArquivoDoZip>(l: T[]) => l.sort((x, y) => x.pasta.localeCompare(y.pasta, 'pt-BR', { numeric: true }) || x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true }));

/** O que tem dentro do .zip ou do .rar, pelo que o arquivo é de verdade (há .rar que é um .zip com o nome trocado). */
export async function dentroDoCompactado(arquivo: Blob, pegar?: PegarLeitor): Promise<ArquivoDoZip[] | null> {
  if (!ehRarPorDentro(new Uint8Array(await arquivo.slice(0, 8).arrayBuffer()))) return dentroDoZip(arquivo);
  const lista = await listaDoRar(await arquivo.arrayBuffer(), MAIOR_NA_TELA, pegar);
  return lista && emOrdem(lista.filter(a => !SOBRA.test(a.caminho)));
}

/** O que a prévia mostra: o PDF, a imagem, o texto (a nota em XML, o SPED) e outro compactado. O resto só baixa. */
export const abreNaPrevia = (nome: string) => /\.(pdf|png|jpe?g|xml|txt|csv|ofx|zip|rar)$/i.test(nome);

const MAXIMO_DE_TEXTO = 200_000;
/** O texto do arquivo (até 200 mil letras), ou undefined quando não é de texto. */
export async function textoDoArquivo(nome: string, arquivo: Blob): Promise<string | undefined> {
  if (!/\.(xml|txt|csv|ofx)$/i.test(nome)) return undefined;
  const bytes = await arquivo.slice(0, MAXIMO_DE_TEXTO).arrayBuffer();
  let t: string;
  // o corte pode cair no meio de uma letra: o { stream: true } não reclama do pedaço que falta
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true }); } catch { t = new TextDecoder('iso-8859-1').decode(bytes); }
  // o XML vem numa linha só: uma etiqueta por linha
  if (/\.xml$/i.test(nome)) t = t.replace(/>\s*</g, '>\n<');
  return t + (arquivo.size > MAXIMO_DE_TEXTO ? '\n…' : '');
}

export const tamanhoDito = (b: number) => (b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.', ',') + ' MB');
