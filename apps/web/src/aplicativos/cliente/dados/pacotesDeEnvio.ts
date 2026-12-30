// Muitos arquivos de uma vez (29/12/2026: "se o cliente tiver 10k de xmls? o programa tem que suportar isso"): em vez de um
// envio por arquivo (10 mil gravações no banco e 10 mil arquivos para o robô guardar), a tela junta tudo em pacotes .zip
// comprimidos, cada um do tamanho que o envio aceita. O .zip grande que o cliente exporta do sistema dele é aberto e refeito
// nesses pacotes. Sem biblioteca: o CompressionStream do navegador.
import { tarefas } from '@nads/core';
import { dentroDoZip } from './zip';

export interface EntradaDoPacote { nome: string; ler: () => Promise<Uint8Array> }
export interface PacoteDeEnvio { bytes: Uint8Array; arquivos: number }

/** quantos arquivos são lidos e comprimidos ao mesmo tempo */
const LOTE = 24;

async function comprimir(b: Uint8Array): Promise<Uint8Array> {
  const fluxo = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

interface Pronta { nome: Uint8Array; crc: number; tamanho: number; dados: Uint8Array; metodo: 0 | 8 }
/** o que a entrada ocupa no .zip: o cabeçalho, os dados e a linha do índice */
const peso = (p: Pronta) => 30 + 46 + 2 * p.nome.length + p.dados.length;
const FIM_DO_ZIP = 22;

function montar(lista: readonly Pronta[]): Uint8Array {
  const saida = new Uint8Array(lista.reduce((s, p) => s + peso(p), FIM_DO_ZIP));
  const v = new DataView(saida.buffer);
  let o = 0;
  const posicoes: number[] = [];
  for (const p of lista) {
    posicoes.push(o);
    v.setUint32(o, 0x04034b50, true); v.setUint16(o + 4, 20, true); v.setUint16(o + 6, 0x0800, true); v.setUint16(o + 8, p.metodo, true);
    v.setUint16(o + 12, 0x21, true); v.setUint32(o + 14, p.crc, true); v.setUint32(o + 18, p.dados.length, true); v.setUint32(o + 22, p.tamanho, true);
    v.setUint16(o + 26, p.nome.length, true);
    saida.set(p.nome, o + 30); saida.set(p.dados, o + 30 + p.nome.length);
    o += 30 + p.nome.length + p.dados.length;
  }
  const indice = o;
  lista.forEach((p, i) => {
    v.setUint32(o, 0x02014b50, true); v.setUint16(o + 4, 20, true); v.setUint16(o + 6, 20, true); v.setUint16(o + 8, 0x0800, true);
    v.setUint16(o + 10, p.metodo, true); v.setUint16(o + 14, 0x21, true); v.setUint32(o + 16, p.crc, true); v.setUint32(o + 20, p.dados.length, true);
    v.setUint32(o + 24, p.tamanho, true); v.setUint16(o + 28, p.nome.length, true); v.setUint32(o + 42, posicoes[i], true);
    saida.set(p.nome, o + 46);
    o += 46 + p.nome.length;
  });
  v.setUint32(o, 0x06054b50, true); v.setUint16(o + 8, lista.length, true); v.setUint16(o + 10, lista.length, true);
  v.setUint32(o + 12, o - indice, true); v.setUint32(o + 16, indice, true);
  return saida;
}

/**
 * Junta os arquivos em pacotes .zip de até `teto` bytes, na ordem em que vieram. Nome repetido ganha " (2)". O arquivo que
 * sozinho, já comprimido, não cabe num pacote volta em `grandes` (e fica de fora).
 */
export async function emPacotes(entradas: readonly EntradaDoPacote[], teto: number, andar?: (feitos: number, total: number) => void): Promise<{ pacotes: PacoteDeEnvio[]; grandes: string[] }> {
  const enc = new TextEncoder();
  const usados = new Map<string, number>();
  const unico = (nome: string) => {
    const n = (usados.get(nome.toLowerCase()) ?? 0) + 1;
    usados.set(nome.toLowerCase(), n);
    const ponto = nome.lastIndexOf('.');
    return n === 1 ? nome : ponto > 0 ? nome.slice(0, ponto) + ' (' + n + ')' + nome.slice(ponto) : nome + ' (' + n + ')';
  };
  const pacotes: PacoteDeEnvio[] = [];
  const grandes: string[] = [];
  let atual: Pronta[] = [], ocupado = FIM_DO_ZIP;
  const fechar = () => { if (atual.length) pacotes.push({ bytes: montar(atual), arquivos: atual.length }); atual = []; ocupado = FIM_DO_ZIP; };
  for (let i = 0; i < entradas.length; i += LOTE) {
    const lidas = await Promise.all(entradas.slice(i, i + LOTE).map(async e => {
      const bytes = await e.ler();
      const menor = await comprimir(bytes);
      return { nome: e.nome, crc: tarefas.crc32(bytes), tamanho: bytes.length, dados: menor.length < bytes.length ? menor : bytes, metodo: (menor.length < bytes.length ? 8 : 0) as 0 | 8 };
    }));
    for (const l of lidas) {
      const pronta: Pronta = { ...l, nome: enc.encode(unico(l.nome)) };
      if (FIM_DO_ZIP + peso(pronta) > teto) { grandes.push(l.nome); continue; }
      if (ocupado + peso(pronta) > teto) fechar();
      atual.push(pronta);
      ocupado += peso(pronta);
    }
    andar?.(Math.min(i + LOTE, entradas.length), entradas.length);
  }
  fechar();
  return { pacotes, grandes };
}

/** O que vai nos pacotes: cada arquivo aceito e, do .zip, o que tem dentro dele. `fora`: quantos eram de outro tipo. */
export async function entradasDosArquivos(arquivos: readonly File[], aceita: (nome: string) => boolean): Promise<{ entradas: EntradaDoPacote[]; fora: number }> {
  const entradas: EntradaDoPacote[] = [];
  let fora = 0;
  for (const a of arquivos) {
    if (!/\.zip$/i.test(a.name)) {
      if (aceita(a.name)) entradas.push({ nome: a.name, ler: async () => new Uint8Array(await a.arrayBuffer()) }); else fora++;
      continue;
    }
    const dentro = await dentroDoZip(a);
    if (!dentro) throw new Error(a.name + ': não deu para abrir o .zip.');
    for (const d of dentro) {
      if (aceita(d.nome)) entradas.push({ nome: (d.pasta ? d.pasta + '/' : '') + d.nome, ler: async () => new Uint8Array(await (await d.abrir()).arrayBuffer()) }); else fora++;
    }
  }
  return { entradas, fora };
}

/** Os arquivos do arraste; a pasta arrastada entrega tudo o que tem dentro (as subpastas também). */
export async function arquivosDoArraste(dados: DataTransfer): Promise<File[]> {
  // as entradas só valem durante o evento: pegar todas antes da primeira espera
  const raizes = [...dados.items].map(i => i.webkitGetAsEntry?.() ?? null).filter((e): e is FileSystemEntry => !!e);
  const soltos = [...dados.files];
  if (!raizes.some(e => e.isDirectory)) return soltos;
  const achados: File[] = [];
  const abrir = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) { achados.push(await new Promise<File>((ok, erro) => (e as FileSystemFileEntry).file(ok, erro))); return; }
    const leitor = (e as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const parte = await new Promise<FileSystemEntry[]>((ok, erro) => leitor.readEntries(ok, erro));
      if (!parte.length) break;
      for (const f of parte) await abrir(f);
    }
  };
  for (const e of raizes) await abrir(e);
  return achados;
}
