// O que vai no .zip do "Baixar do SIEG" (11/11/2026: "preciso também que coloque uma opção de baixar pdf ou uma de baixar os 2").
// O robô monta um .zip só, com os XMLs na raiz e os PDFs das notas na pasta PDF/ (robo/sieg-pdfs.js, 09/11/2026). A escolha é
// feita aqui, na hora de baixar: o pedido ao robô não muda (as chaves do pedidosSieg são as das regras do banco do Entregas).
// Os arquivos são copiados como vieram (já comprimidos): só o índice do .zip é refeito, sem biblioteca.
// O que a pessoa baixa sai em pastas pelo tipo da nota (o dono, 28/12/2026: "ele já saia organizada por pasta o tipo de notas
// danfe e afins"): NF-e/XML, NF-e/DANFE, NF-e/Eventos, CT-e/XML, CT-e/DACTE… e, no mesmo dia, "separar serviço tomado e prestado":
// Serviços tomados/XML, Serviços prestados/DANFSe (NFS-e quando não dá para saber de quem é). O .zip do robô (e o do Drive, que o
// arquivador lê) continua com tudo na raiz: a separação é a última coisa, na hora de baixar.
// Ainda em 28/12/2026 ("ele tá somando entrada e saída"): NF-e e CT-e em pastas de entrada e de saída, pelo XML de cada um; e os
// PDFs passaram a ser feitos na tela (telas/fiscal/sieg/pdfsDoZip.ts): entram aqui por comArquivos.

import { tarefas as t } from '@nads/core';

export type FormatoDoSieg = 'xml' | 'pdf' | 'ambos';

export const FORMATOS_DO_SIEG: { valor: FormatoDoSieg; rotulo: string }[] = [
  { valor: 'xml', rotulo: 'XML' },
  { valor: 'pdf', rotulo: 'PDF' },
  { valor: 'ambos', rotulo: 'XML e PDF' },
];

/** quais notas vão no .zip (28/12/2026): todas, ou só os serviços e os CT-e tomados */
export type NotasDoZip = 'tudo' | 'tomados';
export const NOTAS_DO_ZIP: { valor: NotasDoZip; rotulo: string }[] = [
  { valor: 'tudo', rotulo: 'Tudo' },
  { valor: 'tomados', rotulo: 'Só tomados' },
];

/** O texto do botão: "Baixar XMLs do SIEG", "Baixar PDFs do SIEG" ou "Baixar XMLs e PDFs do SIEG". */
export const rotuloDoBotao = (f: FormatoDoSieg) => 'Baixar ' + (f === 'xml' ? 'XMLs' : f === 'pdf' ? 'PDFs' : 'XMLs e PDFs') + ' do SIEG';

/** O nome do arquivo baixado: "SIEG 2026-10 - X.zip" vira "SIEG 2026-10 - X (PDFs).zip" e "… (XMLs).zip"; com os dois, o mesmo.
 * Só com os tomados, "… - X - Tomados". */
export function nomeDoZip(nome: string, f: FormatoDoSieg, notas: NotasDoZip = 'tudo'): string {
  if (notas === 'tomados') nome = nome.replace(/(\.zip)?$/i, ' - Tomados.zip');
  if (f === 'ambos') return nome;
  return nome.replace(/(\.zip)?$/i, ' (' + (f === 'pdf' ? 'PDFs' : 'XMLs') + ').zip');
}

export const PASTA_PDF = 'PDF/';
/** a chave da nota no Id do XML (44, ou 50 na NFS-e nacional) */
const CHAVE_NO_ID = /Id="(?:NFe|CTe|NFS)(\d{44,50}|\d{6}[A-Z\d]{12}\d{26}|\d{9}[A-Z\d]{12}\d{29})"/;

/** o modelo da chave de 44 (os dois dígitos depois do CNPJ) → a pasta da nota */
const PASTA_DO_MODELO: Record<string, string> = { 55: 'NF-e', 65: 'NFC-e', 57: 'CT-e', 67: 'CT-e' };
/** o nome dos PDFs de cada tipo */
const PASTA_DO_PDF: Record<string, string> = { 'NF-e': 'DANFE', 'NFC-e': 'DANFE', 'CT-e': 'DACTE', 'NFS-e': 'DANFSe' };

/** quem prestou o serviço: está no nome do arquivo ("nfse-<prestador>-<número>") ou na chave de 50 (os eventos); '' = não diz */
const prestadorDoArquivo = (base: string, chave: string) => (chave.length === 50 ? chave.slice(9, 23) : /^nfse-([A-Z\d]{11,14})-/i.exec(base)?.[1] ?? '');

/**
 * A pasta de um arquivo do .zip do robô, pelo nome dele (a chave, "nfse-…", "-evento-"); o que não se reconhece vai para Outros.
 * doc: o CNPJ ou CPF da empresa, para separar o serviço prestado do tomado (sem ele, os dois ficam em NFS-e).
 * lados: a chave da NF-e e do CT-e → entrada ou saída (ladosDasNotas); sem ele, uma pasta só.
 */
export function pastaDoArquivo(nome: string, doc = '', lados?: ReadonlyMap<string, t.sieg.EntradaOuSaida>): string {
  const pdf = nome.startsWith(PASTA_PDF);
  const base = pdf ? nome.slice(PASTA_PDF.length) : nome;
  // o aviso do robô ("LEIA - faltam 3 PDFs.txt") fica à vista, na raiz
  if (/\.txt$/i.test(base)) return '';
  const chave = /^[A-Z\d]{44,50}(?![A-Z\d])/.exec(base)?.[0] ?? '';
  const tipo = /^nfse-/i.test(base) || chave.length === 50 ? 'NFS-e'
    : (chave.length === 44 && PASTA_DO_MODELO[chave.slice(20, 22)]) || (/-nfe\.xml$/i.test(base) ? 'NF-e' : /-cte\.xml$/i.test(base) ? 'CT-e' : '');
  if (!tipo) return 'Outros/';
  const prestador = tipo === 'NFS-e' && doc ? prestadorDoArquivo(base, chave) : '';
  const lado = lados?.get(chave);
  const pasta = !prestador ? tipo + (lado ? ' de ' + (lado === 'saida' ? 'saída' : 'entrada') : '') : t.sieg.mesmoDocumentoDoSieg(prestador, doc) ? 'Serviços prestados' : 'Serviços tomados';
  return pasta + '/' + (pdf ? PASTA_DO_PDF[tipo] : /-evento-/.test(base) ? 'Eventos' : 'XML') + '/';
}
/** a entrada com o nome já na pasta do tipo (sem o "PDF/" do robô) */
const naPasta = (e: Entrada, doc: string, lados?: ReadonlyMap<string, t.sieg.EntradaOuSaida>): Entrada => ({ ...e, nome: pastaDoArquivo(e.nome, doc, lados) + (e.nome.startsWith(PASTA_PDF) ? e.nome.slice(PASTA_PDF.length) : e.nome) });

/**
 * O .zip que a pessoa baixa, só com o formato escolhido ('xml' tira os PDFs, 'pdf' fica só com eles, 'ambos' leva tudo) e em
 * pastas pelo tipo da nota. Recebe o .zip como o robô montou. Devolve { bytes, arquivos } (arquivos: quantos ficaram).
 */
export async function zipNoFormato(bytes: Uint8Array, f: FormatoDoSieg, doc = ''): Promise<{ bytes: Uint8Array; arquivos: number }> {
  const todas = lerIndice(bytes);
  const lados = await ladosDasNotas(todas, doc);
  const ficam = todas
    .filter(e => e.nome !== PASTA_PDF && (f === 'ambos' || e.nome.startsWith(PASTA_PDF) === (f === 'pdf')))
    .map(e => naPasta(e, doc, lados));
  return { bytes: montar(ficam), arquivos: ficam.length };
}

/** o texto de um arquivo do .zip (guardado ou comprimido) */
async function lerTexto(e: Entrada): Promise<string> {
  const b = e.origem;
  const ini = e.local + 30 + u16(b, e.local + 26) + u16(b, e.local + 28);
  const dados = b.slice(ini, ini + e.tamanho);
  if (u16(b, e.central + 10) === 0) return new TextDecoder().decode(dados);
  return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}

const ehNota = (e: Entrada) => !e.nome.startsWith(PASTA_PDF) && /\.xml$/i.test(e.nome) && !/-evento-/.test(e.nome);

/** a chave de cada NF-e, NFC-e e CT-e → entrada ou saída, pelo XML (vazio sem o documento da empresa) */
async function ladosDasNotas(entradas: Entrada[], doc: string): Promise<Map<string, t.sieg.EntradaOuSaida>> {
  const lados = new Map<string, t.sieg.EntradaOuSaida>();
  if (!doc) return lados;
  for (const e of entradas) {
    if (!ehNota(e) || !/-(nfe|cte)\.xml$/i.test(e.nome)) continue;
    const xml = await lerTexto(e);
    const lado = t.sieg.ladoDoXml(xml, doc);
    const chave = CHAVE_NO_ID.exec(xml)?.[1];
    if (lado && chave) lados.set(chave, lado);
  }
  return lados;
}

/** As notas do .zip que não têm o PDF na pasta PDF/, com o texto do XML. */
export async function notasSemPdf(bytes: Uint8Array): Promise<{ nome: string; xml: string }[]> {
  const todas = lerIndice(bytes);
  const comPdf = new Set(todas.filter(e => e.nome.startsWith(PASTA_PDF)).map(e => e.nome.slice(PASTA_PDF.length)).flatMap(n => [n.replace(/\.pdf$/i, ''), n.slice(0, 44)]));
  const faltam: { nome: string; xml: string }[] = [];
  for (const e of todas) if (ehNota(e) && !comPdf.has(e.nome.replace(/(-nfe|-cte)?\.xml$/i, ''))) faltam.push({ nome: e.nome, xml: await lerTexto(e) });
  return faltam;
}

const TABELA_CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABELA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** O .zip com estes arquivos a mais, guardados sem comprimir (o PDF já vem comprimido). */
export function comArquivos(bytes: Uint8Array, novos: { nome: string; dados: Uint8Array }[]): Uint8Array {
  if (!novos.length) return bytes;
  const feitas = novos.map(({ nome, dados }): Entrada => {
    // origem: o cabeçalho local (30 bytes, sem o nome), os dados e o do índice (46), só com o que o montar lê
    const b = new Uint8Array(30 + dados.length + 46);
    const central = 30 + dados.length;
    p32(b, 0, 0x04034b50); p16(b, 4, 20); p16(b, 6, 0x0800); p16(b, 12, 0x21);
    b.set(dados, 30);
    p32(b, central, 0x02014b50); p16(b, central + 4, 20); p16(b, central + 6, 20); p16(b, central + 8, 0x0800); p16(b, central + 14, 0x21);
    p32(b, central + 16, crc32(dados)); p32(b, central + 20, dados.length); p32(b, central + 24, dados.length);
    return { nome, origem: b, central, local: 0, tamanho: dados.length };
  });
  return montar([...lerIndice(bytes), ...feitas]);
}

/** a data (aaaa-mm-dd) do primeiro destes campos que o XML tem; '' = não deu para ler */
function dataDoXml(xml: string, campos: string[]): string {
  for (const c of campos) {
    const v = new RegExp('<(?:\\w+:)?' + c + '(?:\\s[^>]*)?>\\s*([^<]+)').exec(xml)?.[1] || '';
    const iso = /^\d{4}-\d{2}-\d{2}/.exec(v)?.[0];
    if (iso) return iso;
    const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(v);
    if (br) return br[3] + '-' + br[2] + '-' + br[1];
  }
  return '';
}

/**
 * O .zip só com os serviços e os CT-e tomados pelo cliente (doc: o CNPJ ou CPF do cadastro; 28/12/2026), com o PDF e os eventos
 * de cada nota. A regra: core tarefas.sieg.ehTomado. O formato (XML, PDF) é escolhido depois, em cima deste.
 */
export async function zipSoTomados(bytes: Uint8Array, doc: string): Promise<Uint8Array> {
  const todas = lerIndice(bytes);
  /** a nota (o nome do XML sem a extensão ou a chave) → é tomada? */
  const notas = new Map<string, boolean>();
  const ficam = new Set<Entrada>();
  for (const e of todas) {
    if (e.nome.startsWith(PASTA_PDF) || !/\.xml$/i.test(e.nome) || /-evento-/.test(e.nome)) continue;
    const xml = await lerTexto(e);
    const ok = t.sieg.ehTomado(xml, doc);
    notas.set(e.nome.replace(/(-nfe|-cte)?\.xml$/i, ''), ok);
    const chave = CHAVE_NO_ID.exec(xml)?.[1];
    if (chave) notas.set(chave, ok);
    if (ok) ficam.add(e);
  }
  for (const e of todas) {
    const evento = /^(.*)-evento-/.exec(e.nome);
    if (e.nome.startsWith(PASTA_PDF)) {
      const base = e.nome.slice(PASTA_PDF.length).replace(/\.pdf$/i, '');
      if (notas.get(base) ?? notas.get(base.slice(0, 44))) ficam.add(e);
    } else if (evento && (notas.get(evento[1]) ?? t.sieg.eventoPodeSerDeTomado(evento[1], doc))) ficam.add(e);
  }
  return montar(todas.filter(e => ficam.has(e)));
}

/** A nota é de inicio a fim ('aaaa-mm-dd', inclusive)? A que não diz a data fica. */
export function noPeriodo(xml: string, inicio: string, fim: string): boolean {
  const d = dataDoXml(xml, ['dhEmi', 'dEmi', 'dhProc', 'DataEmissao', 'Competencia']);
  return !d || (d >= inicio && d <= fim);
}

/**
 * O .zip do período (11/12/2026): os .zip dos meses num só, com as notas emitidas de inicio a fim ('aaaa-mm-dd', inclusive).
 * O PDF e o evento (cancelamento) acompanham a nota; o evento de nota que não está nos .zip vale pela data dele. O XML sem data
 * que dê para ler fica, para nenhuma nota sumir calada.
 */
export async function zipDoPeriodo(zips: Uint8Array[], inicio: string, fim: string, f: FormatoDoSieg, doc = ''): Promise<{ bytes: Uint8Array; arquivos: number }> {
  const todas = zips.flatMap(lerIndice);
  const dentro = (d: string) => !d || (d >= inicio && d <= fim);
  const ficam = new Set<Entrada>();
  /** a nota (a chave ou o nome do XML sem a extensão) → está no período? */
  const notas = new Map<string, boolean>();
  const eventos: { e: Entrada; chave: string; data: string }[] = [];
  for (const e of todas) {
    if (e.nome.startsWith(PASTA_PDF) || !/\.xml$/i.test(e.nome)) continue;
    const xml = await lerTexto(e);
    const evento = /^(.*)-evento-/.exec(e.nome);
    if (evento) { eventos.push({ e, chave: evento[1], data: dataDoXml(xml, ['dhEvento', 'dhRegEvento', 'dhProc']) }); continue; }
    const ok = noPeriodo(xml, inicio, fim);
    notas.set(e.nome.replace(/(-nfe|-cte)?\.xml$/i, ''), ok);
    const chave = CHAVE_NO_ID.exec(xml)?.[1];
    if (chave) notas.set(chave, ok);
    if (ok) ficam.add(e);
  }
  for (const x of eventos) if (notas.get(x.chave) ?? dentro(x.data)) ficam.add(x.e);
  for (const e of todas) {
    if (!e.nome.startsWith(PASTA_PDF)) continue;
    const base = e.nome.slice(PASTA_PDF.length).replace(/\.pdf$/i, '');
    if (notas.get(base) ?? notas.get(base.slice(0, 44)) ?? true) ficam.add(e);
  }
  const lados = await ladosDasNotas([...ficam], doc);
  // o mesmo arquivo em dois meses entra uma vez; outro arquivo com o mesmo nome ganha um número
  const usados = new Map<string, number>();
  const saida: Entrada[] = [];
  for (const e of todas) {
    if (!ficam.has(e) || (f === 'xml' && e.nome.startsWith(PASTA_PDF)) || (f === 'pdf' && !e.nome.startsWith(PASTA_PDF))) continue;
    let { nome } = naPasta(e, doc, lados);
    const crc = u32(e.origem, e.central + 16);
    const base = nome;
    let n = 1;
    while (usados.has(nome) && usados.get(nome) !== crc) nome = base.replace(/(\.[^.]+)?$/, ' (' + ++n + ')$1');
    if (usados.has(nome)) continue;
    usados.set(nome, crc);
    saida.push({ ...e, nome });
  }
  return { bytes: montar(saida), arquivos: saida.length };
}

type Entrada = { nome: string; origem: Uint8Array; central: number; local: number; tamanho: number };

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const p16 = (b: Uint8Array, i: number, v: number) => { b[i] = v & 0xff; b[i + 1] = (v >>> 8) & 0xff; };
const p32 = (b: Uint8Array, i: number, v: number) => { b[i] = v & 0xff; b[i + 1] = (v >>> 8) & 0xff; b[i + 2] = (v >>> 16) & 0xff; b[i + 3] = (v >>> 24) & 0xff; };

/** As entradas do .zip pelo índice do fim (o diretório central): o nome, onde estão e o tamanho comprimido. */
function lerIndice(b: Uint8Array): Entrada[] {
  let fim = b.length - 22;
  while (fim >= 0 && u32(b, fim) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('o arquivo não é um .zip');
  const total = u16(b, fim + 10);
  let j = u32(b, fim + 16);
  const saida: Entrada[] = [];
  const texto = new TextDecoder('utf-8');
  for (let n = 0; n < total; n++) {
    if (u32(b, j) !== 0x02014b50) throw new Error('o índice do .zip está quebrado');
    const tamNome = u16(b, j + 28);
    saida.push({ nome: texto.decode(b.subarray(j + 46, j + 46 + tamNome)), origem: b, central: j, local: u32(b, j + 42), tamanho: u32(b, j + 20) });
    j += 46 + tamNome + u16(b, j + 30) + u16(b, j + 32);
  }
  return saida;
}

/** Um .zip novo com estas entradas (os dados copiados do original, o nome talvez trocado). */
function montar(entradas: Entrada[]): Uint8Array {
  const cod = new TextEncoder();
  const locais: Uint8Array[] = [];
  const centrais: Uint8Array[] = [];
  let pos = 0;
  for (const e of entradas) {
    const b = e.origem;
    const nome = cod.encode(e.nome);
    const ini = e.local + 30 + u16(b, e.local + 26) + u16(b, e.local + 28);
    const dados = b.subarray(ini, ini + e.tamanho);
    const local = new Uint8Array(30 + nome.length);
    local.set(b.subarray(e.local, e.local + 30));
    // o CRC e os tamanhos do índice (sem o "vem depois dos dados", o bit 3, e com o aviso de nome em UTF-8, o 11) e o nome novo, sem campo extra
    p16(local, 6, (u16(b, e.central + 8) & ~0x0008) | 0x0800);
    p32(local, 14, u32(b, e.central + 16)); p32(local, 18, e.tamanho); p32(local, 22, u32(b, e.central + 24));
    p16(local, 26, nome.length); p16(local, 28, 0);
    local.set(nome, 30);
    const central = new Uint8Array(46 + nome.length);
    central.set(b.subarray(e.central, e.central + 46));
    p16(central, 8, (u16(b, e.central + 8) & ~0x0008) | 0x0800);
    p16(central, 28, nome.length); p16(central, 30, 0); p16(central, 32, 0);
    p32(central, 42, pos);
    central.set(nome, 46);
    locais.push(local, dados);
    centrais.push(central);
    pos += local.length + dados.length;
  }
  const tamDir = centrais.reduce((s, c) => s + c.length, 0);
  const fim = new Uint8Array(22);
  p32(fim, 0, 0x06054b50); p16(fim, 8, entradas.length); p16(fim, 10, entradas.length); p32(fim, 12, tamDir); p32(fim, 16, pos);
  const saida = new Uint8Array(pos + tamDir + 22);
  let k = 0;
  for (const parte of [...locais, ...centrais, fim]) { saida.set(parte, k); k += parte.length; }
  return saida;
}
