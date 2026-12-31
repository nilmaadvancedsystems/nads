// Arquivador NOVO da pasta "Claudio Secretario": determinístico, sem o Claude (Vitor, 20/10/2026).
//
// As regras moram em arquivador-regras.js (puro, testado). Aqui fica o que mexe em disco: varrer a origem, ler cada
// arquivo (texto do PDF, XML, OFX, TXT, planilha; abre .zip/.rar/.7z), pedir a decisão às regras, conferir o destino
// (nunca sobrescreve: mesmo conteúdo = já arquivado; mesmo nome com conteúdo diferente = sufixo " (N)", Dicionário §2) e,
// só em PRODUCAO, levar ao destino e registrar. Dentro do mesmo disco (o G: do Google Drive em streaming) o original é
// MOVIDO (rename: no Drive vira troca de pasta no servidor, sem baixar nem subir de novo; 23/10/2026); só a cópia para outro
// cliente (a NFS-e da Nilma no tomador, a regra das duas clientes), o de dentro de um .zip e a origem em outro disco
// (a entrada local) gravam o conteúdo, conferem o hash e mandam o original para a quarentena.
//
// Modos:
//   SIMULACAO (padrão)  só lê. Grava o relatório e o plano na pasta de controle deste arquivador (fora do Drive e fora
//                       do repositório da rotina antiga). Não copia, não move, não renomeia nada.
//   PRODUCAO            copia para G:\Meu Drive\2026, move o original para a quarentena própria e o que não deu para
//                       NÃO IDENTIFICADOS\<execução>\. Exige --confirmo e se recusa se a rotina antiga estiver rodando.
//
// A rotina antiga (/organizar, repositório GUSTAVO\claudio) continua sendo a que vale: daqui só se LÊ o manifesto e a
// planilha de cadastro dela. A pasta de controle deste arquivador é outra (ARQ_NOVO_CONTROLE).
//
// Uso:
//   node arquivador-novo.js                              simulação da pasta inteira
//   node arquivador-novo.js --incluir-nao-identificados  simula também o que está em NÃO IDENTIFICADOS
//   node arquivador-novo.js --pasta "2026-09"            só uma subpasta da origem
//   node arquivador-novo.js --publicar                   publica a execução em arquivamentos/ (aba Arquivo do nads)
//   node arquivador-novo.js --producao --confirmo        arquiva de verdade (NÃO ligado no robô)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const R = require('./arquivador-regras');

const ORIGEM = process.env.ARQ_NOVO_ORIGEM || 'G:\\Meu Drive\\Claudio Secretario';
const CLIENTES = process.env.ARQ_NOVO_CLIENTES || R.RAIZ_CLIENTES;
const ROTINA = process.env.ARQUIVO_RAIZ || 'C:\\Users\\DPTO FISCAL 004\\GUSTAVO\\claudio';
const PLANILHA = path.join(ROTINA, 'necessario para o claude', 'dados agentes', 'cadastro_empresas_unificado.xlsx');
const MANIFESTO_ANTIGO = path.join(ROTINA, '_CONTROLE', 'MANIFESTO', 'manifesto.jsonl');
const K = require('./arquivador-chaves');
const TRAVA_ANTIGA = path.join(ROTINA, '_CONTROLE', '_execucao.lock');
// fora do AppData (26/10/2026: o AppData visto de dentro e de fora do Claude para Windows são dois; pastas-locais.js)
const CONTROLE = process.env.ARQ_NOVO_CONTROLE || require('./pastas-locais').CONTROLE;
const NAO_IDENTIFICADOS = 'NÃO IDENTIFICADOS';
const UNRAR = 'C:\\Program Files\\WinRAR\\UnRAR.exe';
const TAR = 'C:\\Windows\\System32\\tar.exe';
const PAGINAS_LIDAS = 3;   // Dicionário §12: leitura mínima (página 1; Santander na 2)
const OCR_LIGADO = process.env.ARQ_NOVO_OCR !== '0';   // OCR do escaneado (21/10/2026); ARQ_NOVO_OCR=0 desliga

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const dois = n => String(n).padStart(2, '0');
function carimbo(d) { return d.getFullYear() + dois(d.getMonth() + 1) + dois(d.getDate()) + '-' + dois(d.getHours()) + dois(d.getMinutes()) + dois(d.getSeconds()); }

// ---------------------------------------------------------------------------------------------------------------------
// cadastro: a planilha da rotina (só leitura) + as pastas que já existem em G:\Meu Drive\2026
// ---------------------------------------------------------------------------------------------------------------------
// Fonte do cadastro (decisão do Vitor, 21/10/2026: "o regime do nads vale"): o Cadastro do nads + o Entregas, lidos do
// banco e guardados em cadastro.json no controle; a planilha da rotina antiga só para o código que o banco não tem.
// opcoes.fonte = 'planilha' usa só a planilha (para medir contra a história nas mesmas condições da rotina antiga).
const CAD = require('./arquivador-cadastro');
function carregarCadastro(opcoes) {
  opcoes = opcoes || {};
  let planilha = [];
  try { planilha = CAD.lerPlanilha(opcoes.planilha || PLANILHA); } catch (e) { /* sem a planilha antiga: só o banco */ }
  const cache = opcoes.fonte === 'planilha' ? null : CAD.lerCache(path.join(opcoes.controle || CONTROLE, 'cadastro.json'));
  const { linhas, divergencias } = CAD.juntar({ planilha, entregas: cache ? cache.entregas : [], nads: cache ? cache.nads : [] });
  let pastas = [];
  try { pastas = fs.readdirSync(opcoes.clientes || CLIENTES, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch (e) { /* sem Drive: só a planilha */ }
  const cad = R.montarCadastro(linhas, pastas);
  // as outras raízes de ano (23/10/2026: a raiz pelo ano da competência) e o mapa da migração (a pasta de origem como pista)
  const porAno = new Map();
  const raizes = path.dirname(opcoes.clientes || CLIENTES);
  for (let ano = R.ANO_MINIMO; ano <= new Date().getFullYear(); ano++) {
    if (ano === R.ANO_DAS_PASTAS) continue;
    try { porAno.set(ano, fs.readdirSync(path.join(raizes, String(ano)), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)); } catch (e) { /* a raiz do ano ainda não existe */ }
  }
  let mapa = null;
  try { mapa = require('./arquivador-migracao').carregar({ controle: opcoes.controle || CONTROLE }); } catch (e) { /* sem o mapa: só o conteúdo */ }
  R.comAnosEMapa(cad, porAno, mapa);
  cad.divergencias = divergencias;
  cad.fonte = cache ? 'Cadastro do nads + Entregas (lido em ' + cache.em + '), planilha antiga só como reserva' : 'planilha da rotina antiga';
  return cad;
}
/** Relê o cadastro do banco (Entregas + nads) e grava o cache; sem banco, fica o cache que houver. */
async function atualizarCadastro(opcoes) {
  opcoes = opcoes || {};
  try {
    const db = opcoes.db || require('./firestore-client').getDb('entregas-2e5e2');
    // com prazo (23/10/2026: o banco parou de responder e o ciclo ficou esperando): sem resposta, fica o cache
    let t;
    // o contínuo (opcoes.ouvir) liga o ouvinte uma vez e depois não lê mais nada (arquivador-cadastro.ouvir); as rodadas
    // avulsas (a correção, a rotina) leem uma vez, como antes
    const arq = path.join(opcoes.controle || CONTROLE, 'cadastro.json');
    await Promise.race([opcoes.ouvir ? CAD.ouvir(db, arq, opcoes.log) : CAD.atualizar(db, arq),
      new Promise((_, rej) => { t = setTimeout(() => rej(new Error('o banco não respondeu em 45 s')), opcoes.prazoMs || 45000); if (t.unref) t.unref(); })]).finally(() => clearTimeout(t));
    return true;
  } catch (e) { if (opcoes.log) opcoes.log('cadastro: não li o banco (' + e.message + '); fica o cache/planilha'); return false; }
}

/** Manifesto da rotina antiga: hash → caminho arquivado (para "já arquivado anteriormente"). */
function indiceDoManifesto(arquivo) {
  const idx = new Map();
  let texto = '';
  try { texto = fs.readFileSync(arquivo, 'utf8'); } catch (e) { return idx; }
  for (const l of texto.split(/\r?\n/)) {
    if (!l.trim()) continue;
    let r; try { r = JSON.parse(l); } catch (e) { try { r = JSON.parse(l.replace(/\\/g, '/')); } catch (e2) { continue; } }
    const full = caminhoArquivado(r.destino_final, r.nome_final);
    for (const k of ['hash_origem', 'hash_destino']) if (r[k] && !idx.has(r[k])) idx.set(r[k], full);
  }
  return idx;
}
/** O manifesto às vezes grava a pasta, às vezes a pasta já com o nome: devolve sempre o caminho do arquivo. */
function caminhoArquivado(destino, nome) {
  const d = String(destino || '').replace(/\//g, '\\').replace(/\\+$/, '');
  const n = String(nome || '');
  return n && d.toLowerCase().endsWith('\\' + n.toLowerCase()) ? d : d + '\\' + n;
}

/**
 * 03: "conta que aparece em extrato já arquivado de um cliente → é dele". Lê os extratos/comprovantes que a rotina já
 * arquivou (pelo manifesto dela) e anota banco:conta → cliente. O banco e o cliente vêm do CAMINHO onde o arquivo está
 * (…\<cód> - <nome>\CONTÁBIL\EXTRATOS\AAAA\MM\BANCÁRIOS\<BANCO>\), não de adivinhação. Grava contas.json no controle.
 */
async function aprenderContas(opcoes) {
  opcoes = Object.assign({ controle: CONTROLE }, opcoes);
  const idx = {};
  const vistos = new Set();
  let lidos = 0;
  for (const l of fs.readFileSync(opcoes.manifestoAntigo || MANIFESTO_ANTIGO, 'utf8').split(/\r?\n/)) {
    if (!l.trim()) continue;
    let r; try { r = JSON.parse(l); } catch (e) { try { r = JSON.parse(l.replace(/\\/g, '/')); } catch (e2) { continue; } }
    const full = caminhoArquivado(r.destino_final, r.nome_final);
    if (!/\.pdf$/i.test(full) || vistos.has(full.toLowerCase())) continue;
    vistos.add(full.toLowerCase());
    const m = /\\(\d+) - [^\\]+\\CONT[ÁA]BIL\\(?:EXTRATOS\\\d{4}\\[^\\]+\\(?:BANC[ÁA]RIOS|COMPROVANTES|APLICA[ÇC][ÕO]ES|MAQUININHAS)\\([^\\]+)|RECEBIMENTO DE CLIENTES)\\/i.exec(full);
    if (!m || !m[2]) continue;
    let buf; try { buf = fs.readFileSync(full); } catch (e) { continue; }
    const t = await textoDoPdf(buf);
    if (++lidos % 200 === 0 && opcoes.log) opcoes.log('  contas: ' + lidos + ' arquivos lidos');
    const h = sha(buf);
    for (const c of R.contasDoTexto(t.paginas.join('\n'))) {
      const k = m[2].toUpperCase() + ':' + c;
      idx[k] = idx[k] || {};
      (idx[k][m[1]] = idx[k][m[1]] || []).push(h);
    }
  }
  fs.mkdirSync(opcoes.controle, { recursive: true });
  fs.writeFileSync(path.join(opcoes.controle, 'contas.json'), JSON.stringify({ em: new Date().toISOString(), arquivosLidos: lidos, contas: idx }));
  return idx;
}
/** contas.json → Map(banco:conta → Map(cliente → Set(hash))). */
function lerContas(controle) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(controle || CONTROLE, 'contas.json'), 'utf8'));
    return new Map(Object.entries(j.contas).map(([k, v]) => [k, new Map(Object.entries(v).map(([c, hs]) => [+c, new Set(hs)]))]));
  } catch (e) { return null; }
}

// ---------------------------------------------------------------------------------------------------------------------
// leitura dos arquivos
// ---------------------------------------------------------------------------------------------------------------------
/** Texto das primeiras páginas de um PDF, página por página. */
// O pdf.js que vem dentro do pdf-parse, chamado direto: pelo pdf-parse, um PDF lido logo depois de outro às vezes dava
// "bad XRef entry" (o documento anterior não era fechado antes do próximo; metade das NFC-e da GRANMIX falhava assim).
// Aqui cada documento recebe a sua cópia dos bytes e é fechado (destroy) antes do seguinte.
let PDFJS = null;
// mais(paginas, total) → os números de outras páginas a ler, que voltam em "fim" (a cédula de crédito, 23/12/2026)
async function textoDoPdf(buffer, mais) {
  if (!PDFJS) { PDFJS = require('pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js'); PDFJS.disableWorker = true; }
  const paginas = [];
  const log = console.log, warn = console.warn;
  console.log = () => {}; console.warn = () => {};   // o pdf.js fala sozinho ("Indexing all PDF objects")
  let doc = null;
  try {
    doc = await PDFJS.getDocument({ data: new Uint8Array(buffer) });
    const ler = async i => {
      let t = '';
      try {
        const tc = await (await doc.getPage(i)).getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false });
        let ultimoY;
        for (const it of tc.items) { if (ultimoY === undefined || ultimoY === it.transform[5]) t += it.str; else t += '\n' + it.str; ultimoY = it.transform[5]; }
      } catch (e) { /* página sem texto */ }
      return t;
    };
    for (let i = 1; i <= Math.min(PAGINAS_LIDAS, doc.numPages); i++) paginas.push(await ler(i));
    const fim = [];
    for (const i of mais ? mais(paginas, doc.numPages) : []) fim.push(await ler(i));
    return { paginas, total: doc.numPages, fim };
  } catch (e) {
    return { paginas: [], total: 0, erro: e.message };
  } finally {
    if (doc) { try { await doc.destroy(); } catch (e) { /* já fechado */ } }
    console.log = log; console.warn = warn;
  }
}
function textoDoXml(buffer) {
  const cab = buffer.slice(0, 200).toString('latin1');
  return /encoding=["']ISO-8859-1|encoding=["']windows-1252/i.test(cab) ? buffer.toString('latin1') : buffer.toString('utf8');
}
/** O Excel 2003 em XML (SpreadsheetML): a raiz <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"> logo no começo do arquivo. */
function ehSpreadsheetMl(buffer) {
  return !!buffer && buffer.length > 100 && /<Workbook\b[^>]*urn:schemas-microsoft-com:office:spreadsheet/i.test(buffer.slice(0, 1500).toString('utf8'));
}
function linhasDaPlanilha(buffer, nome) {
  const erro = console.error;
  console.error = () => {};   // o xlsx reclama de zip "Bad uncompressed size" e lê assim mesmo
  try {
    const XLSX = require('xlsx');
    const ehCsv = /\.csv$/i.test(nome);
    const lerCsv = () => XLSX.read((s => (s.includes('\uFFFD') ? buffer.toString('latin1') : s))(buffer.toString('utf8')), { type: 'string', raw: true });
    const wb = ehCsv ? lerCsv() : XLSX.read(buffer, { type: 'buffer', sheetRows: 15 });
    const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }).slice(0, 15);
    // o extrato em planilha: os meses de TODOS os lançamentos (a planilha lida é só o começo; o mês da pasta pode estar errado e o arquivo pode juntar vários meses).
    // linhas.meses = { 'AAAA-MM': quantidade } (sem a linha de saldo anterior); só quando o começo parece extrato (Data + Lançamento/Histórico + Valor/Crédito/Débito/Saldo)
    const topo = linhas.map(l => (l || []).join(' ')).join(' ').toUpperCase();
    if (/\bDATA\b/.test(topo) && /(LAN[CÇ]AMENTO|HIST[OÓ]RICO|DESCRI)/.test(topo) && /(VALOR|CR[EÉ]DITO|D[EÉ]BITO|SALDO)/.test(topo)) {
      const cheio = ehCsv ? wb : XLSX.read(buffer, { type: 'buffer' });
      const todas = XLSX.utils.sheet_to_json(cheio.Sheets[cheio.SheetNames[0]], { header: 1, raw: true });
      const meses = {};
      for (const l of todas) {
        if (!l || /SALDO (ANTERIOR|BLOQUEADO)/i.test(l.join(' '))) continue;
        for (const c of l.slice(0, 3)) {
          let a = null, m = null;
          if (typeof c === 'string' && /^\s*\d{2}\/\d{2}\/\d{4}\s*$/.test(c)) { m = +c.slice(3, 5); a = +c.slice(6, 10); }
          else if (typeof c === 'number' && c > 40000 && c < 60000) { const d = new Date(Date.UTC(1899, 11, 30) + c * 86400000); a = d.getUTCFullYear(); m = d.getUTCMonth() + 1; }
          if (a && m >= 1 && m <= 12) { const k = a + '-' + String(m).padStart(2, '0'); meses[k] = (meses[k] || 0) + 1; break; }
        }
      }
      linhas.meses = meses;
    }
    return linhas;
  } catch (e) { return []; } finally { console.error = erro; }
}
// o OCR adiantado do escaneado que foi para a fila: { hash: Promise<resultado> }, no máximo OCR_ADIANTADOS pendentes (o
// buffer fica preso até a leitura acabar); o lote do OCR usa o resultado e o tira daqui
const OCR_ADIANTADOS = 60;
const ocrAdiantado = new Map();
// imagem: o OCR da imagem (27/10/2026), com os mesmos trabalhadores
// ou { lista, tempoMs }: as páginas do PDF a ler (a cédula registrada em cartório, 23/12/2026)
const lerPorOcr = (buffer, imagem) => (imagem && imagem.lista ? require('./arquivador-ocr').ocrDoPdf(buffer, imagem) : imagem ? require('./arquivador-ocr').ocrDaImagem(buffer) : require('./arquivador-ocr').ocrDoPdf(buffer));
function adiantarOcr(hash, buffer, imagem) {
  if (ocrAdiantado.has(hash) || ocrAdiantado.size >= OCR_ADIANTADOS) return;
  const p = lerPorOcr(buffer, imagem);
  ocrAdiantado.set(hash, p);
  // o que ninguém veio buscar (a passada parou antes do lote do OCR) sai em 30 min e abre a vaga
  p.then(() => { const t = setTimeout(() => { if (ocrAdiantado.get(hash) === p) ocrAdiantado.delete(hash); }, 30 * 60000); if (t.unref) t.unref(); });
}
function ocrDe(hash, buffer, imagem) {
  const p = ocrAdiantado.get(hash);
  if (p) { ocrAdiantado.delete(hash); return p; }
  return lerPorOcr(buffer, imagem);
}

/**
 * O pacote de transmissão do Sintegra para a SEFAZ (o TED): tem extensão .zip, mas não é zip — o cabeçalho "02CL_PADRAO
 * CONV57/95 …" e o conteúdo comprimido no formato da SEFAZ (27/10/2026: 225 parados, o contínuo achava que estavam chegando).
 */
const ehTedSintegra = b => !!b && b.length > 11 && b.slice(0, 11).toString('latin1') === '02CL_PADRAO';

/** O que as regras precisam de cada formato. */
/** O texto de um RTF: tira os grupos de controle (fonte, cor, estilo), os comandos e as chaves; \'e9 vira "é"; \par e \line viram quebra de linha. */
function textoDoRtf(buffer) {
  let s = buffer.toString('latin1').replace(/\r?\n/g, '');   // a quebra de linha do arquivo RTF não conta (só o \\par): "Demonstra\r\nção" é "Demonstração"
  s = s.replace(/\{\\\*[^{}]*\}/g, '').replace(/\{\\(fonttbl|colortbl|stylesheet|info|header|footer)(?:[^{}]|\{[^{}]*\})*\}/g, '');
  s = s.replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  s = s.replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode(+n < 0 ? +n + 65536 : +n));
  s = s.replace(/\\(par|line|row)\b ?/g, '\n').replace(/\\(tab|cell)\b ?/g, ' ');
  s = s.replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '').replace(/\\([\\{}])/g, '$1');
  s = s.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const i = s.search(/\bCNPJ\s*:/i);
  if (i > 0) { const ini = s.lastIndexOf('\n', Math.max(0, i - 2)); s = s.slice(Math.max(0, s.lastIndexOf('\n', ini - 1) + 1)); }
  return s;
}
/**
 * A camada de texto ilegível (09/11/2026): a fonte embutida sem o mapa de caracteres faz o PDF "ter texto", mas o texto
 * são caracteres de controle no lugar das letras (o protocolo de cancelamento do SIARE, a alteração da JUCEMG, o
 * comprovante do MEI: 403 de 510 caracteres eram de controle). Um em cada cinco caracteres visíveis de controle (ou o
 * "não sei" �) já não é texto de gente: o PDF vai ao OCR como o escaneado.
 * E a fonte com as letras trocadas por outras ("Consulta Regularidade do Empregador FGTS.pdf": "!"! #$#%&&&'!( )*+ … DEFD30GHIJKEGD3LMNMOD"):
 * com 150 letras ou mais, menos de 27% de vogais (o português escrito fica perto de 45%; nos 261 PDFs já arquivados da amostra de 09/11/2026 o
 * menor foi 37,8%, um extrato do BB; nos ilegíveis dos NÃO IDENTIFICADOS, 22% a 26%).
 */
function textoIlegivel(paginas) {
  const t = (Array.isArray(paginas) ? paginas : [paginas]).join('\n');
  const visiveis = (t.match(/\S/g) || []).length;
  if (visiveis < 40) return false;
  const lixo = (t.match(/[\u0000-\u0008\u000e-\u001f\u007f�]/g) || []).length;
  if (lixo / visiveis >= 0.2) return true;
  const sem = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const letras = (sem.match(/[A-Za-z]/g) || []).length;
  return letras >= 150 && (sem.match(/[AEIOUaeiou]/g) || []).length / letras < 0.27;
}
/**
 * O OCR que falhou (09/11/2026: o prazo de 90 s, o trabalhador morto) num arquivo sem texto: nada do conteúdo foi lido, então
 * as regras não arquivam só pelo nome. O mesmo arquivo com o OCR que funciona tem o teto de 0,8 e fica em NÃO IDENTIFICADOS
 * (NFSE 23970 JEQUITIARA, 413: arquivado com o OCR que passou do prazo, NÃO IDENTIFICADO com o OCR de 42%). Fica como o
 * escaneado sem leitura (CONTEUDO_SEM_TEXTO; o mapa da migração ainda decide pela pasta) e o reprocesso lê de novo.
 */
function semArquivarSemLeitura(entrada, d) {
  if (!d || d.acao !== 'ARQUIVAR' || !entrada || !entrada.ocr || !entrada.ocr.erro) return d;
  if ([].concat(entrada.texto || []).join('').replace(/\s/g, '').length >= 40) return d;
  return { acao: 'NAO_IDENTIFICADO', motivo: 'CONTEUDO_SEM_TEXTO', codigo: 'E307', confianca: 0, tipo: d.tipo || null, setor: d.setor || null, cliente: d.cliente || null, clienteNome: d.clienteNome || null,
    evidencias: (d.evidencias || []).concat('o OCR falhou e o conteúdo não foi lido: não arquiva só pelo nome (seria ' + (d.destinoRelativo || d.tipo || '?') + '); volta na próxima rodada (09/11/2026)') };
}
async function montarEntrada(nome, rel, buffer, op) {
  const e = { nome, rel, hash: sha(buffer), tamanho: buffer.length };
  const ext = (/\.([a-z0-9]+)$/i.exec(nome) || [])[1];
  switch ((ext || '').toLowerCase()) {
    case 'pdf': {
      const t = await textoDoPdf(buffer, R.paginasDoFimDaCedula);
      const daCedula = R.fimDaCedula(t.fim);
      e.texto = t.paginas; if (daCedula) e.texto[e.texto.length - 1] += '\n' + daCedula;   // na última lida: as regras olham só as 3 primeiras
      e.paginas = t.total;
      if (t.erro) e.erroLeitura = t.erro;
      // a cédula atrás da certidão do cartório: a certidão tem texto, a cédula é imagem (umas 14 páginas; por isso o prazo maior)
      const doCartorio = OCR_LIGADO ? R.paginasDaCedulaDoCartorio(t.paginas, t.total) : [];
      if (doCartorio.length) {
        const pedido = { lista: doCartorio, tempoMs: 5 * 60000 };
        if (op && op.adiarOcr) { e.precisaOcr = true; adiantarOcr(e.hash, buffer, pedido); break; }
        const o = await ocrDe(e.hash, buffer, pedido);
        const cedula = R.textoDaCedulaDoCartorio(o.paginas);
        e.ocr = { confianca: o.confianca, ms: o.ms, erro: o.erro || null };
        if (cedula) e.texto = cedula;
        break;
      }
      // escaneado (sem camada de texto, ou quase nada): OCR das primeiras páginas (arquivador-ocr.js)
      // (09/11/2026) e a camada de texto que é lixo (a fonte sem o mapa de caracteres: caracteres de controle e "!"#$%&'" no
      // lugar das letras, como nos PDFs impressos do SIARE, da JUCEMG e do Portal do Empreendedor): conta como sem texto
      if (OCR_LIGADO && (e.texto.join('').replace(/\s/g, '').length < 40 || textoIlegivel(e.texto))) {
        // o contínuo manda o escaneado para a fila do OCR (26/10/2026): o lote não espera a leitura da imagem
        // e o OCR já começa, em paralelo (os trabalhadores do Tesseract rodam em outras threads): quando o lote do OCR
        // chegar, a leitura está pronta (26/10/2026: o lote do OCR de 12 levava ~52 s e parava a fila comum)
        if (op && op.adiarOcr) { e.precisaOcr = true; adiantarOcr(e.hash, buffer); break; }
        const o = await ocrDe(e.hash, buffer);
        e.ocr = { confianca: o.confianca, ms: o.ms, erro: o.erro || null };
        if (o.paginas.length && o.paginas.join('').replace(/\s/g, '').length >= 40 && !textoIlegivel(o.paginas)) { e.texto = o.paginas; e.paginas = e.paginas || o.total; }
      }
      break;
    }
    case 'xml': e.xml = textoDoXml(buffer); if (ehSpreadsheetMl(buffer)) { e.planilha = linhasDaPlanilha(buffer, nome); e.planilhaXml = true; } break;
    // o Excel 2003 salvo como "Planilha XML" (SpreadsheetML; 29/10/2026: "BALANÇOS2020.xml", "Bradesco_12012024_102533.XMLS"): lido como a planilha
    case 'xmls': if (ehSpreadsheetMl(buffer)) { e.planilha = linhasDaPlanilha(buffer, nome); e.planilhaXml = true; } break;
    // o .ofc (OFC, o extrato da Caixa/Inter no formato antigo do Money; Vitor, 30/10/2026): lido como o OFX
    case 'ofx': case 'ofc': e.ofx = buffer.toString('latin1'); break;
    // o RTF dos termos e demonstrativos do Alterdata ("292TermoDRE11.2025.rtf"): o texto sem os comandos do RTF, como se fosse a página de um PDF
    case 'rtf': if (/^\s*\{\\rtf/.test(buffer.slice(0, 16).toString('latin1'))) { e.texto = [textoDoRtf(buffer)]; e.paginas = 1; } break;
    case 'txt': {
      const u8 = buffer.slice(0, 64 * 1024).toString('utf8');
      e.txt = u8.includes('\uFFFD') ? buffer.slice(0, 64 * 1024).toString('latin1') : u8;
      // os meses de todos os lançamentos do extrato em texto ("13/03/2025 RENTAB…"): { 'AAAA-MM': n } (o arquivo todo, não só o começo)
      if (/EXTRATO DE\s*:/i.test(e.txt.slice(0, 600).normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) {
        const todo = buffer.toString('latin1'), meses = {};
        for (const m of todo.matchAll(/^\s*(\d{2})\/(\d{2})\/(\d{4})\s+(?!SALDO)\S/gm)) { const k = m[3] + '-' + m[2]; meses[k] = (meses[k] || 0) + 1; }
        e.txtMeses = meses;
      }
      break;
    }
    case 'xlsx': case 'xls': case 'csv': e.planilha = linhasDaPlanilha(buffer, nome); break;
    case 'zip': if (ehTedSintegra(buffer)) e.tedSintegra = true; break;
    // a DMED gerada (.DEC; 29/10/2026): o começo do arquivo ("DMED|2023|2022|…", "DECPJ|<CNPJ>|…") diz o declarante e os anos
    case 'dec': e.dec = buffer.slice(0, 4096).toString('latin1'); break;
    // a imagem escaneada (27/10/2026, Vitor: os comprovantes "Imagem (10).jpg" do Posto Berizal) é lida por OCR, como o PDF
    // escaneado: na fila do OCR do contínuo (adiarOcr) ou na hora
    case 'jpg': case 'jpeg': case 'png': {
      if (R.ehFoto(nome)) break;   // a foto é ignorada (10/11/2026): nem vai ao Tesseract (só a de dentro de um compactado ainda chega aqui)
      // só imagem de verdade (JPEG FF D8, PNG 89 50 4E 47): o resto nem vai ao Tesseract
      if (!OCR_LIGADO || !(buffer.length > 8 && ((buffer[0] === 0xff && buffer[1] === 0xd8) || buffer.readUInt32BE(0) === 0x89504e47))) break;
      if (op && op.adiarOcr) { e.precisaOcr = true; adiantarOcr(e.hash, buffer, true); break; }
      const o = await ocrDe(e.hash, buffer, true);
      e.ocr = { confianca: o.confianca, ms: o.ms, erro: o.erro || null };
      if (o.paginas.length && o.paginas.join('').replace(/\s/g, '').length >= 40) e.texto = o.paginas;
      break;
    }
    // sem extensão e pequeno (27/10/2026: o registro de envio do emissor, "env-lot=…-env-sinc-lot.xml"): o texto vai para as regras
    default: if (!ext && buffer.length < 4096) e.semExtensao = buffer.toString('latin1'); break;
  }
  return e;
}

// ---------------------------------------------------------------------------------------------------------------------
// compactados (Dicionário §1, 01 Fase 1b): .zip lido aqui mesmo; .rar/.7z pelo tar do Windows ou pelo UnRAR
// ---------------------------------------------------------------------------------------------------------------------
/** Arquivos de um .zip: [{ nome, buffer }]. Só "stored" e "deflate" (o que os portais e o Windows geram). */
function abrirZip(buf) {
  let fimCd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fimCd = i; break; }
  if (fimCd < 0) throw new Error('zip sem diretório central');
  const n = buf.readUInt16LE(fimCd + 10);
  let p = buf.readUInt32LE(fimCd + 16);
  const out = [];
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip corrompido');
    const flags = buf.readUInt16LE(p + 8), metodo = buf.readUInt16LE(p + 10), comp = buf.readUInt32LE(p + 20);
    const lNome = buf.readUInt16LE(p + 28), lExtra = buf.readUInt16LE(p + 30), lCom = buf.readUInt16LE(p + 32), loc = buf.readUInt32LE(p + 42);
    const nome = buf.slice(p + 46, p + 46 + lNome).toString(flags & 0x800 ? 'utf8' : 'latin1');
    p += 46 + lNome + lExtra + lCom;
    if (nome.endsWith('/')) continue;
    if (flags & 1) throw new Error('zip com senha');
    const ini = loc + 30 + buf.readUInt16LE(loc + 26) + buf.readUInt16LE(loc + 28);
    const dados = buf.slice(ini, ini + comp);
    if (metodo === 0) out.push({ nome, buffer: dados });
    else if (metodo === 8) out.push({ nome, buffer: zlib.inflateRawSync(dados) });
    else throw new Error('zip com compressão ' + metodo);
  }
  return out;
}
function abrirComFerramenta(arquivo) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arqnovo-'));
  try {
    try { execFileSync(TAR, ['-xf', arquivo, '-C', tmp], { stdio: 'ignore', timeout: 120000 }); }
    catch (e) {
      if (!/\.rar$/i.test(arquivo) || !fs.existsSync(UNRAR)) throw new Error('FERRAMENTA_EXTRACAO_AUSENTE');
      execFileSync(UNRAR, ['x', '-o+', '-inul', arquivo, tmp + path.sep], { stdio: 'ignore', timeout: 120000 });
    }
    const out = [];
    const andar = d => { for (const it of fs.readdirSync(d, { withFileTypes: true })) { const c = path.join(d, it.name); if (it.isDirectory()) andar(c); else out.push({ nome: path.relative(tmp, c), buffer: fs.readFileSync(c) }); } };
    andar(tmp);
    return out;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
/** Abre recursivamente (zip dentro de zip). */
function membros(nome, buffer, arquivoNoDisco) {
  let lista;
  if (/\.zip$/i.test(nome)) lista = abrirZip(buffer);
  else {
    let alvo = arquivoNoDisco;
    let tmpArq = null;
    if (!alvo) { tmpArq = path.join(os.tmpdir(), 'arqnovo-' + sha(buffer).slice(0, 12) + path.extname(nome)); fs.writeFileSync(tmpArq, buffer); alvo = tmpArq; }
    try { lista = abrirComFerramenta(alvo); } finally { if (tmpArq) fs.rmSync(tmpArq, { force: true }); }
  }
  const out = [];
  for (const m of lista) {
    if (/\.(zip|rar|7z)$/i.test(m.nome)) { for (const s of membros(m.nome, m.buffer)) out.push({ nome: m.nome + '\\' + s.nome, buffer: s.buffer }); }
    else out.push(m);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// varredura (Dicionário §1: recursiva; fora NÃO IDENTIFICADOS, CLAUDE FAVOR NÃO MEXER e pastas com "_")
// ---------------------------------------------------------------------------------------------------------------------
/**
 * A pasta "Gravações do robô" da Claudio Secretario (22/12/2026): os roteiros do Gravador de rotinas (ensino-no-drive.js), que
 * alguém lê ali, texto e fotos juntos. O arquivador levava o .txt para NÃO IDENTIFICADOS e deixava as fotos.
 */
const ehGravacaoDoRobo = rel => /^GRAVACOES DO ROBO$/.test(R.norm(String(rel || '').split(/[\\/]/)[0]).trim());
function varrer(origem, opcoes) {
  const out = [];
  const andar = (dir, rel) => {
    let itens = [];
    try { itens = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    itens.sort((a, b) => a.name.localeCompare(b.name));
    for (const it of itens) {
      const r = rel ? rel + '\\' + it.name : it.name;
      if (it.isDirectory()) {
        if (it.name.startsWith('_') || /^CLAUDE FAVOR N[ÃA]O MEXER$/i.test(it.name) || (!rel && ehGravacaoDoRobo(it.name))) continue;
        if (it.name === NAO_IDENTIFICADOS && !opcoes.incluirNaoIdentificados) continue;
        andar(path.join(dir, it.name), r);
      } else if (!it.name.startsWith('_nao_identificados') && it.name !== 'desktop.ini' && !R.ehFoto(it.name)) out.push(r);   // a foto: ignorada (10/11/2026)
    }
  };
  const base = opcoes.pasta ? path.join(origem, opcoes.pasta) : origem;
  andar(base, opcoes.pasta || '');
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// o destino: nunca sobrescreve
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Confere o destino de uma decisão de ARQUIVAR. Devolve { situacao: 'NOVO'|'JA_ARQUIVADO', nomeFinal, onde }.
 * Mesmo conteúdo já gravado (no mesmo nome, num " (N)" da mesma pasta, ou registrado no manifesto da rotina antiga com
 * o arquivo ainda lá) = JA_ARQUIVADO. Nome ocupado por outro conteúdo = próximo " (N)" livre (Dicionário §2).
 */
/**
 * O XML igual com bytes diferentes (23/10/2026: o mesmo evento solto e de dentro do .zip do SIEG, um com BOM e o outro
 * sem): o conteúdo sem BOM, sem espaço nas pontas e com quebra de linha única. Só para XML; os outros, o hash de sempre.
 */
// A nota autorizada é a mesma quando a chave E o protocolo de autorização são os mesmos (23/10/2026: a mesma NF-e com e
// sem "<?xml …?>", vinda do emissor e do SIEG); o evento, pela chave, tipo, sequência e protocolo.
function conteudoXml(buf) {
  const t = buf.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  const g = re => (re.exec(t) || [])[1] || '';
  const prot = g(/<nProt>(\d{10,20})</);
  const ev = g(/<tpEvento>(\d{6})</);
  const ch = ev ? g(/<ch(?:NFe|CTe|MDFe)>(\d{6}[A-Z\d]{12}\d{26})</) : g(/Id="(?:NFe|CTe|MDFe)(\d{6}[A-Z\d]{12}\d{26})"/);
  if (ch && prot) return 'XML:' + ch + ':' + (ev ? ev + ':' + g(/<nSeqEvento>(\d+)</) + ':' : '') + prot;
  return sha(Buffer.from(t, 'utf8'));
}
/**
 * O conteúdo de verdade, quando o mesmo documento pode ter bytes diferentes: o XML (conteudoXml) e o PDF gerado de novo, que só
 * muda a hora da geração (arquivador-pdf-igual.js; 22/12/2026). Os outros: null (vale o sha256).
 */
function conteudoIgual(nome, buf) {
  if (!buf) return null;
  if (/\.xml$/i.test(nome)) return conteudoXml(buf);
  if (/\.pdf$/i.test(nome)) return require('./arquivador-pdf-igual').conteudoPdf(buf);
  return null;
}
function conteudoDe(p, ctx) {
  const k = 'xml:' + p;
  if (!ctx.hashes.has(k)) {
    let h = '', buf = null;
    try { if (/\.(xml|pdf)$/i.test(p) && fs.statSync(p).isFile()) { buf = fs.readFileSync(p); h = conteudoIgual(p, buf) || ''; } } catch (e) {}
    ctx.hashes.set(k, h);
    // abriu o destino uma vez: o índice guarda o conteúdo dele (não abre de novo)
    if (buf && ctx.conteudos) { if (!ctx.hashes.has(p)) ctx.hashes.set(p, sha(buf)); ctx.conteudos.anotar([ctx.hashes.get(p), h], p); }
  }
  return ctx.hashes.get(k);
}
/** A raiz de um ano: a irmã da de clientes (G:\Meu Drive\2026 → G:\Meu Drive\2024); sem ano, a de clientes. */
function raizDoAno(clientes, ano) {
  if (!ano) return clientes;
  const base = path.basename(clientes);
  if (base === String(ano)) return clientes;
  if (!/^\d{4}$/.test(base) && +ano === R.ANO_DAS_PASTAS) return clientes;   // raiz de teste sem o ano no nome
  return path.join(path.dirname(clientes), String(ano));
}
/**
 * O mesmo PDF já na pasta do destino com OUTRO nome, posto por outro robô ou por alguém (22/12/2026: o robô do FGTS grava
 * "FGTS 10-2026 0126110971678661-6.pdf" e o arquivador gravava a mesma guia como "FGTS 10-2026.pdf"). O índice de conteúdo só
 * conhece o que o próprio arquivador gravou. Só abre (no G:, abrir é baixar) o que tem o mesmo tamanho, e o tamanho é conferido
 * só em pasta pequena: as de guias têm poucos arquivos; as de notas, que têm centenas, já são decididas pelo nome.
 */
const IRMAOS_NO_MAXIMO = 60;
function igualComOutroNome(pasta, nomeFinal, hash, ctx) {
  const tam = ctx.tamanhos && ctx.tamanhos.get(hash);
  if (!tam || !/\.pdf$/i.test(nomeFinal)) return null;
  const listas = ctx.irmaos || (ctx.irmaos = new Map()), k = pasta.toLowerCase();
  if (!listas.has(k)) {
    let l = [];
    try { l = fs.readdirSync(pasta, { withFileTypes: true }).filter(e => e.isFile() && /\.pdf$/i.test(e.name)).map(e => e.name); } catch (e) { /* a pasta ainda não existe */ }
    listas.set(k, l.length > IRMAOS_NO_MAXIMO ? [] : l.map(n => { const p = path.join(pasta, n); try { return { p, tam: fs.statSync(p).size }; } catch (e) { return null; } }).filter(Boolean));
  }
  for (const x of listas.get(k)) if (x.tam === tam && !ctx.reservados.has(x.p.toLowerCase()) && hashDe(x.p, ctx) === hash) return x.p;
  return null;
}
function conferirDestino(d, hash, ctx, soNaPasta, hashXml) {
  const pasta = path.join(d.raiz || ctx.clientes, d.destinoRelativo);
  // o índice de conteúdo (arquivador-conteudos.js; 23/10/2026): o mesmo conteúdo já arquivado NESTA pasta, sem abrir o destino
  if (ctx.conteudos) for (const onde of ctx.conteudos.achar(hash, hashXml)) {
    if (path.dirname(onde).toLowerCase() === pasta.toLowerCase() && !ctx.reservados.has(onde.toLowerCase()) && existe(onde, ctx)) return { situacao: 'JA_ARQUIVADO', nomeFinal: path.basename(onde), onde };
  }
  const anterior = ctx.manifesto.get(hash);
  // soNaPasta (as cópias, ex. a NFS-e da Nilma no tomador): o manifesto antigo só vale se o arquivo dele está NESTA pasta
  if (anterior && existe(anterior, ctx) && (!soNaPasta || path.dirname(anterior).toLowerCase() === pasta.toLowerCase())) return { situacao: 'JA_ARQUIVADO', nomeFinal: path.basename(anterior), onde: anterior };
  const irmao = igualComOutroNome(pasta, d.nomeFinal, hash, ctx);
  if (irmao) return { situacao: 'JA_ARQUIVADO', nomeFinal: path.basename(irmao), onde: irmao };
  const ext = path.extname(d.nomeFinal), base = d.nomeFinal.slice(0, d.nomeFinal.length - ext.length);
  for (let k = 0; k < 500; k++) {
    const nome = k === 0 ? d.nomeFinal : base + ' (' + k + ')' + ext;
    const alvo = path.join(pasta, nome);
    const chave = alvo.toLowerCase();
    if (ctx.reservados.has(chave)) { const r = ctx.reservados.get(chave); if (r === hash || (hashXml && ctx.reservadosXml && ctx.reservadosXml.get(chave) === hashXml)) return { situacao: 'JA_ARQUIVADO', nomeFinal: nome, onde: alvo + ' (neste lote)' }; continue; }
    if (!existe(alvo, ctx)) { ctx.reservados.set(chave, hash); if (hashXml) (ctx.reservadosXml || (ctx.reservadosXml = new Map())).set(chave, hashXml); return { situacao: 'NOVO', nomeFinal: nome, onde: alvo }; }
    if (hashDe(alvo, ctx) === hash || (hashXml && conteudoDe(alvo, ctx) === hashXml)) return { situacao: 'JA_ARQUIVADO', nomeFinal: nome, onde: alvo };
  }
  throw new Error('nomes esgotados em ' + pasta);
}
/**
 * (Vitor, 05/11/2026: "juntar pela pasta existente") o pagamento de fornecedor (…\PAGAMENTOS DE FORNECEDORES\ANO\MM\<FORNECEDOR>) vai para a pasta que JÁ existe
 * no mês para o mesmo fornecedor: a de nome igual; senão, a ÚNICA que começa com as mesmas duas primeiras palavras ("FOX BRAVO …"), ou com a mesma palavra
 * quando o fornecedor tem uma só. Mais de uma candidata ou nenhuma: fica o nome calculado (pasta nova).
 */
/**
 * (Vitor, 09/11/2026, decisão 5) a foto (.jpg/.jpeg/.png) de boleto ou comprovante cujo beneficiário não foi lido: a cópia REPETIDA vai para a QUARENTENA (DESCARTAR;
 * nada é apagado) e a única fica em NÃO IDENTIFICADOS. Repetida: o mesmo conteúdo (sha256) já arquivado (o índice de conteúdo ou o manifesto, e o arquivo ainda lá), ou
 * outra foto igual em NÃO IDENTIFICADOS (ctx.fotosDoNi: sha256 → caminhos; a primeira na ordem fica, as outras vão).
 */
function fotoRepetida(entrada, d, ctx, rel) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || !entrada.hash || !/\.(jpe?g|png)$/i.test(String(entrada.nome || ''))) return d;
  if (!(d.evidencias || []).some(e => /o benefici[aá]rio d[oa] (pagamento|boleto) n[aã]o foi lido/.test(e))) return d;
  const fora = p => !/\\N[ÃA]O IDENTIFICADOS\\|\\QUARENTENA\\/i.test(String(p));
  const arquivadas = [];
  if (ctx.conteudos) for (const onde of ctx.conteudos.achar(entrada.hash)) if (fora(onde) && existe(onde, ctx)) arquivadas.push(onde);
  const doManifesto = ctx.manifesto && ctx.manifesto.get ? ctx.manifesto.get(entrada.hash) : null;
  if (!arquivadas.length && doManifesto && fora(doManifesto) && existe(doManifesto, ctx)) arquivadas.push(doManifesto);
  let porque = null;
  if (arquivadas.length) porque = 'o mesmo conteúdo já está arquivado (' + arquivadas[0] + ')';
  else if (ctx.fotosDoNi && ctx.fotosDoNi.has(entrada.hash)) {
    const iguais = ctx.fotosDoNi.get(entrada.hash);
    const primeira = iguais[0];
    if (iguais.length > 1 && primeira.toLowerCase() !== String(rel).toLowerCase()) porque = 'outra foto igual em NÃO IDENTIFICADOS fica no lugar dela (' + primeira + ')';
  }
  if (!porque) return d;
  return { acao: 'DESCARTAR', motivo: 'FOTO_REPETIDA', confianca: 1, tipo: 'DESCARTE', cliente: d.cliente || null, evidencias: (d.evidencias || []).concat('foto de boleto/comprovante sem o beneficiário lido e repetida: ' + porque + '; vai para a quarentena, nada é apagado (Vitor, 09/11/2026, decisão 5)') };
}
/** As fotos (.jpg/.jpeg/.png) soltas em NÃO IDENTIFICADOS: sha256 → [caminhos relativos, em ordem]. Guarda o hash por caminho+tamanho+data (o reprocesso roda em lotes). */
const _hashDasFotos = new Map();
function indiceDasFotosDoNi(pastaNi, todos) {
  const idx = new Map();
  for (const r of (todos || arquivosDosNaoIdentificados(pastaNi)).filter(x => /\.(jpe?g|png)$/i.test(x)).sort()) {
    const p = path.join(pastaNi, r);
    let st; try { st = fs.statSync(p); } catch (e) { continue; }
    const k = p.toLowerCase() + '|' + st.size + '|' + Math.round(st.mtimeMs);
    let h = _hashDasFotos.get(k);
    if (!h) { try { h = sha(fs.readFileSync(p)); } catch (e) { continue; } _hashDasFotos.set(k, h); }
    (idx.get(h) || idx.set(h, []).get(h)).push(r);
  }
  return idx;
}
/**
 * (Vitor, 09/11/2026, decisão 10) o documento pessoal e a consulta do QSA/MEI/REDESIM vão para SOCIETÁRIO\DOCUMENTOS; se o cliente já tem no SOCIETÁRIO (na raiz do ano do
 * destino) uma subpasta de documentos ("DOCUMENTOS DE SÓCIOS", "Documentos Pessoais", "SÓCIOS"), vai para ela.
 */
function pastaDeDocumentosQueJaExiste(d, ctx) {
  const partes = String(d.destinoRelativo || '').split('\\');
  if (partes.length !== 3 || partes[1] !== 'SOCIETÁRIO' || partes[2] !== 'DOCUMENTOS') return;
  let pastas = [];
  try { pastas = fs.readdirSync(path.join(d.raiz || ctx.clientes, partes[0], partes[1]), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name); } catch (e) { return; }
  const achada = ['DOCUMENTOS DE SOCIOS', 'DOCUMENTOS PESSOAIS', 'DOCUMENTOS DOS SOCIOS', 'SOCIOS', 'DOCUMENTOS'].map(n => pastas.find(p => R.norm(p).trim() === n)).find(Boolean);
  if (!achada || achada === partes[2]) return;
  partes[2] = achada;
  d.destinoRelativo = partes.join('\\');
  (d.evidencias || (d.evidencias = [])).push('a subpasta de documentos que o cliente já tem no SOCIETÁRIO: "' + achada + '" (Vitor, 09/11/2026, decisão 10)');
}
// o banco do arquivador ("BANCO DO BRASIL") no id do cadastro (bancos-nilma: "bb"), como o drive-indice
const ID_DO_BANCO = { 'BANCO DO BRASIL': 'bb', BB: 'bb', SICOOB: 'sicoob', BRADESCO: 'bradesco', NUBANK: 'nubank', CAIXA: 'caixa', ITAU: 'itau', SANTANDER: 'santander', BNB: 'bnb',
  INTER: 'inter', 'MERCADO PAGO': 'mercadopago', CORA: 'cora', PAGBANK: 'pagbank', C6: 'c6', STONE: 'stone', SICREDI: 'sicredi', CRESOL: 'cresol', 'BTG PACTUAL': 'btg', SAFRA: 'safra', BANRISUL: 'banrisul', INFINITEPAY: 'infinitepay' };
/**
 * (Vitor, 09/11/2026, decisão 6) grava no cadastro do cliente (Entregas: clientes/{id}.contasBancarias, só acrescenta, o padrão do contas-bancarias.js) o banco/conta
 * dos extratos arquivados de um banco que ele ainda não tinha, e uma linha na auditoria. Só em PRODUÇÃO e só o que chegou ao destino; erro no banco não desfaz nada.
 */
async function cadastrarBancosDosExtratos(itens, opcoes) {
  const log = opcoes.log || (() => {});
  const porConta = new Map();
  for (const it of itens.concat(...itens.map(x => x.filhos || []))) {
    const c = it.cadastrarBanco;
    if (!c || it.acao !== 'ARQUIVAR' || !it.gravadoEm || it.erro) continue;
    const id = ID_DO_BANCO[c.banco];
    if (!id) { log('cadastro: banco ' + c.banco + ' sem id no cadastro; não gravei a conta de ' + it.rel); continue; }
    const k = c.codigo + '|' + id + '|' + c.agencia + '|' + c.conta;
    if (!porConta.has(k)) porConta.set(k, { codigo: c.codigo, conta: { banco: id, agencia: c.agencia, conta: c.conta }, arquivo: it.nome, banco: c.banco });
  }
  // a mesma conta lida para dois clientes no mesmo lote: não grava em nenhum (seria uma conta ambígua no cadastro)
  const donos = new Map();
  const kc = x => x.conta.banco + '|' + x.conta.agencia + '|' + x.conta.conta;
  for (const x of porConta.values()) (donos.get(kc(x)) || donos.set(kc(x), new Set()).get(kc(x))).add(x.codigo);
  for (const [k, x] of [...porConta]) if (donos.get(kc(x)).size > 1) { porConta.delete(k); log('cadastro: a conta ' + x.banco + ' ag. ' + x.conta.agencia + ' c/c ' + x.conta.conta + ' foi lida para mais de um cliente; não gravei'); }
  if (!porConta.size) return [];
  const db = opcoes.db || require('./firestore-client').getDb('entregas-2e5e2');
  const { FieldValue } = require('firebase-admin/firestore');
  const cb = require('./contas-bancarias');
  const feitas = [];
  for (const x of porConta.values()) {
    try {
      const codigos = [String(x.codigo), Number(x.codigo)];
      const docs = (await db.collection('clientes').where('codigoOrigem', 'in', codigos).limit(5).get()).docs.map(s => Object.assign({ id: s.id }, s.data())).filter(c => c.ativo !== false);
      if (docs.length !== 1) { log('cadastro: o código ' + x.codigo + ' tem ' + docs.length + ' clientes ativos no banco; não gravei a conta ' + x.banco); continue; }
      const novas = await cb.aprenderContas(db, docs[0], [x.conta], 'arquivador', FieldValue, false);
      if (!novas.length) continue;
      feitas.push(x);
      await db.collection('auditoria').add({ acao: 'banco_cadastrado_pelo_arquivador', detalhe: x.codigo + ' · ' + x.banco + ' ag. ' + x.conta.agencia + ' c/c ' + x.conta.conta + ' (lido no extrato ' + x.arquivo + ')',
        origem: 'arquivador', feitoPor: '', feitoPorNome: 'Arquivador (robô)', quando: new Date().toISOString() }).catch(() => {});
      log('cadastro: conta do ' + x.banco + ' (ag. ' + x.conta.agencia + ' c/c ' + x.conta.conta + ') entrou no cliente ' + x.codigo);
    } catch (e) { log('cadastro: não gravei a conta ' + x.banco + ' do cliente ' + x.codigo + ' (' + e.message + ')'); }
  }
  return feitas;
}
function pastaDoFornecedorQueJaExiste(d, ctx) {
  const partes = String(d.destinoRelativo || '').split('\\');
  const i = partes.indexOf('PAGAMENTOS DE FORNECEDORES');
  if (i < 0 || partes.length !== i + 4) return;
  const forn = partes[i + 3], mes = path.join(d.raiz || ctx.clientes, partes.slice(0, i + 3).join('\\'));
  let pastas = [];
  try { pastas = fs.readdirSync(mes, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name); } catch (e) { return; }
  const pal = s => R.norm(s).split(/[^A-Z0-9]+/).filter(Boolean);
  if (pastas.some(p => R.norm(p) === R.norm(forn))) return;
  const f = pal(forn), k = Math.min(2, f.length);
  if (!f.length || f.slice(0, k).join('').length < 3) return;
  const iguais = pastas.filter(p => { const w = pal(p); return w.length >= k && w.slice(0, k).join(' ') === f.slice(0, k).join(' '); });
  if (iguais.length !== 1) return;
  partes[i + 3] = iguais[0];
  d.destinoRelativo = partes.join('\\');
  (d.evidencias || (d.evidencias = [])).push('a pasta do fornecedor que já existe no mês: "' + iguais[0] + '" em vez de "' + forn + '" (Vitor, 05/11/2026)');
}
// "existe" é qualquer coisa com o nome (a rotina antiga deixou PASTAS chamadas "CONTRATO.pdf"): ocupado, vai para " (N)"
function existe(p, ctx) { if (!ctx.existe.has(p)) { let ok = false; try { fs.statSync(p); ok = true; } catch (e) {} ctx.existe.set(p, ok); } return ctx.existe.get(p); }
function hashDe(p, ctx) {
  if (!ctx.hashes.has(p)) {
    let h = '', buf = null;
    try { if (fs.statSync(p).isFile()) { buf = fs.readFileSync(p); h = sha(buf); } } catch (e) {}
    ctx.hashes.set(p, h);
    if (buf && ctx.conteudos) { const hx = conteudoIgual(p, buf); if (hx) ctx.hashes.set('xml:' + p, hx); ctx.conteudos.anotar([h, hx], p); }
  }
  return ctx.hashes.get(p);
}

/**
 * Move um arquivo. Entre discos (o G: do Drive para a quarentena no C:) o rename do Windows não vale (EXDEV): copia,
 * confere o hash da cópia e só então tira o original. Nunca sobrescreve o destino.
 */
function mover(de, para) {
  try { fs.renameSync(de, para); return; } catch (e) { if (e.code !== 'EXDEV') throw e; }
  const buf = fs.readFileSync(de);
  fs.writeFileSync(para, buf, { flag: 'wx' });
  if (sha(fs.readFileSync(para)) !== sha(buf)) { try { fs.unlinkSync(para); } catch (x) { /* fica a cópia ruim */ } throw new Error('a cópia para ' + para + ' não conferiu; o original ficou'); }
  fs.unlinkSync(de);
}

// ---------------------------------------------------------------------------------------------------------------------
// a execução
// ---------------------------------------------------------------------------------------------------------------------
async function executar(opcoes) {
  opcoes = Object.assign({ modo: 'SIMULACAO', origem: ORIGEM, clientes: CLIENTES, controle: CONTROLE }, opcoes);
  for (const [k, v] of [['origem', ORIGEM], ['clientes', CLIENTES], ['controle', CONTROLE]]) if (!opcoes[k]) opcoes[k] = v;   // undefined passado não apaga o padrão
  const producao = opcoes.modo === 'PRODUCAO';
  if (producao) {
    if (!opcoes.confirmo) throw new Error('PRODUCAO exige --confirmo');
    try { const st = fs.statSync(opcoes.travaAntiga || TRAVA_ANTIGA); if (Date.now() - st.mtimeMs < 4 * 36e5) throw new Error('a rotina antiga está rodando (_execucao.lock): não arquivo ao mesmo tempo'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  const agora = new Date();
  const id = (producao ? 'EXEC-' : 'SIM-') + carimbo(agora) + '-NOVO';
  const cadastro = opcoes.cadastro || carregarCadastro(opcoes);
  const ctx = { cadastro, hoje: agora, contas: opcoes.contas || lerContas(opcoes.controle), clientes: opcoes.clientes, manifesto: opcoes.manifesto || indiceDoManifesto(opcoes.manifestoAntigo || MANIFESTO_ANTIGO), reservados: new Map(), existe: new Map(), hashes: new Map(),
    conteudos: opcoes.conteudos || null,
    chaves: opcoes.chaves || K.carregar({ controle: opcoes.controle, manifestoAntigo: opcoes.manifestoAntigo || MANIFESTO_ANTIGO, raiz: opcoes.clientes }),
    // a decisão do admin no nads (23/10/2026, arquivador-manual.js): { [rel]: { codigo, tipoDoc, competencia, por } ou { descartar, por } }
    manual: opcoes.manual || null,
    // (09/11/2026) as fotos soltas em NÃO IDENTIFICADOS por conteúdo (só no reprocesso; fotoRepetida)
    fotosDoNi: opcoes.fotosDoNi || null, ultimoRecurso: !!opcoes.ultimoRecurso };
  // (22/12/2026) cada arquivo uma vez só: o fs.watch avisa a pasta nova E cada arquivo dela, e o mesmo arquivo vinha duas vezes no
  // lote. O segundo virava "já arquivado (neste lote)" e disputava o original com o primeiro: ou dava "saiu da pasta", ou mandava o
  // original para a quarentena antes de ele ir para o cliente (as NF-e 513 e 10305 da 363 em 08/12)
  const vistos = new Set();
  const arquivos = (opcoes.arquivos || varrer(opcoes.origem, opcoes)).filter(r => { const k = path.normalize(r).toLowerCase(); return vistos.has(k) ? false : !!vistos.add(k); });   // o modo contínuo passa o lote pronto
  const itens = [];
  const log = opcoes.log || (() => {});
  log(id + ': ' + arquivos.length + ' arquivo(s) na origem');

  // a leitura em paralelo (23/10/2026: no G: em streaming, ler é baixar; ~1 s por arquivo um de cada vez, 5 a 8 por
  // segundo com 8 juntos): até opcoes.leiturasJuntas (8) adiantadas, na ordem do lote. Desde 26/10/2026 a extração
  // (o texto do PDF, o OCR, a planilha) também vem adiantada, junto com a leitura; só a decisão, que reserva os nomes
  // no destino, segue uma de cada vez e na ordem (o mesmo resultado de antes)
  const tempos = { leituraMs: 0, decisaoMs: 0, gravacaoMs: 0 };
  const juntas = Math.max(1, +opcoes.leiturasJuntas || 8);
  const leituras = new Map();
  const preparar = async (rel, b, mtime) => {
    if (/\.(zip|rar|7z)$/i.test(rel) && !ehTedSintegra(b)) return { b };
    let entrada;
    try { entrada = await montarEntrada(path.basename(rel), rel, b, { adiarOcr: !!opcoes.adiarOcr }); } catch (e) { return { b, erroEntrada: e }; }
    // a data do arquivo (28/10/2026: a raiz do ano da planilha de controle sem ano no nome nem na pasta)
    try { entrada.dataArquivo = (mtime || (await fs.promises.stat(path.join(opcoes.origem, rel))).mtime).toISOString(); } catch (e) { /* membro de zip: sem data */ }
    return { b, entrada };
  };
  // opcoes.ler (30/12/2026): o contínuo lê direto do Google (leitura-pelo-google.js); sem ela, pelo disco
  const lerArquivo = opcoes.ler || (c => fs.promises.readFile(c).then(b => ({ b })));
  const adiantar = i => { if (i < arquivos.length && !leituras.has(i)) leituras.set(i, lerArquivo(path.join(opcoes.origem, arquivos[i])).then(x => preparar(arquivos[i], x.b, x.mtime), e => ({ e }))); };
  for (let i = 0; i < arquivos.length; i++) {
    const rel = arquivos[i];
    const caminho = path.join(opcoes.origem, rel);
    if ((i + 1) % 500 === 0) log('  ' + (i + 1) + '/' + arquivos.length);
    for (let j = i; j < i + juntas; j++) adiantar(j);
    const t0 = Date.now();
    const lido = await leituras.get(i); leituras.delete(i);
    tempos.leituraMs += Date.now() - t0;
    // erro de leitura (o arquivo ainda subindo de outro PC, preso por outro programa): fica e tenta depois
    // o arquivo que sumiu da origem entre a listagem e a leitura (alguém moveu/apagou no Drive) saiu da pasta: não é erro (07/11/2026)
    if (lido.e && lido.e.code === 'ENOENT') { itens.push({ rel, acao: 'FICA', motivo: 'SAIU_DA_PASTA', sumiu: true, confianca: 0, evidencias: ['o arquivo saiu da pasta antes de ser lido'] }); continue; }
    if (lido.e) { itens.push({ rel, acao: 'FICA', motivo: 'ARQUIVO_INACESSIVEL', temporario: true, confianca: 0, evidencias: [lido.e.message] }); continue; }
    const buffer = lido.b;
    const t1 = Date.now();
    const pai = { rel, hash: sha(buffer), tamanho: buffer.length };
    if (/\.(zip|rar|7z)$/i.test(rel) && !ehTedSintegra(buffer)) {
      let lista;
      try { lista = membros(path.basename(rel), buffer, caminho); }
      catch (e) { itens.push(Object.assign(pai, { acao: 'NAO_IDENTIFICADO', motivo: /FERRAMENTA/.test(e.message) ? 'FERRAMENTA_EXTRACAO_AUSENTE' : 'ARQUIVO_COMPACTADO_CORROMPIDO', confianca: 0, evidencias: [e.message] })); continue; }
      const filhos = [];
      for (const m of lista) filhos.push(await decidirUm(path.basename(m.nome.replace(/\\/g, '/')), rel + '\\' + m.nome, m.buffer, ctx));
      await clienteDosIrmaos(filhos, lista, ctx);
      itens.push(Object.assign(pai, { acao: 'CONTEINER', filhos, confianca: filhos.length ? Math.min(...filhos.map(f => f.confianca || 0)) : 0 }));
      continue;
    }
    // o conteúdo pequeno fica com o item até o fim (a quarentena do "já arquivado" grava dele, sem ler o G: de novo)
    // (09/11/2026) a extração que lança (PDF/planilha que derruba o leitor) fica só neste arquivo: ele não sai do lugar e
    // volta depois; antes o throw derrubava o lote inteiro (e o reprocesso com ele)
    if (lido.erroEntrada) { itens.push({ rel, nome: path.basename(rel), hash: pai.hash, acao: 'FICA', motivo: 'ERRO_NA_LEITURA', temporario: true, erro: 'leitura do conteúdo: ' + (lido.erroEntrada.message || String(lido.erroEntrada)), confianca: 0, evidencias: ['a leitura do conteúdo falhou: ' + (lido.erroEntrada.message || String(lido.erroEntrada))], copias: [] }); continue; }
    itens.push(Object.assign(await decidirUm(path.basename(rel), rel, buffer, ctx, lido.entrada), { tamanho: buffer.length }, producao && buffer.length <= 1024 * 1024 ? { _buf: buffer } : {}));
    tempos.decisaoMs += Date.now() - t1;
  }

  await resolverEsperas(itens, opcoes, ctx);
  for (const it of itens) { delete it._buffer; for (const f of it.filhos || []) delete f._buffer; }
  const resultado = { id, modo: opcoes.modo, em: agora.toISOString(), origem: opcoes.origem, itens, tempos };
  const t2 = Date.now();
  try { if (producao) await aplicar(resultado, opcoes, ctx); } finally { for (const it of itens) delete it._buf; }
  tempos.gravacaoMs = Date.now() - t2;
  if (opcoes.registrar !== false) gravarRegistros(resultado, opcoes);   // o modo contínuo tem o diário dele
  if (opcoes.publicar) await publicar(resultado, opcoes);
  if (!opcoes.manterOcr) await encerrarOcr();   // o contínuo mantém os trabalhadores do OCR entre os lotes
  return resultado;
}

/**
 * O cliente dos irmãos do mesmo zip (Vitor, 05/11/2026: "quero que isso não aconteça de novo": o zip de movimento da FREEDOM, da COFFEE, da FAST…
 * chega solto, os extratos acham o cliente pela conta e os comprovantes do mesmo zip ficavam sem cliente). Quando ao menos dois membros acharam o
 * cliente por prova forte (a conta do cadastro, o CNPJ do documento, o hash, a pasta conferida) e todos esses dizem o MESMO cliente, o membro que
 * ficou só sem o cliente (CLIENTE_NAO_LOCALIZADO) é decidido de novo como se estivesse na pasta desse cliente; vale só se agora ARQUIVA nele.
 * O caminho do membro (rel) não muda.
 */
const PROVA_FORTE = new Set(['conta', 'doc', 'hash', 'pastaConferida']);
async function clienteDosIrmaos(filhos, lista, ctx) {
  const fortes = filhos.filter(f => f.acao === 'ARQUIVAR' && f.cliente != null && PROVA_FORTE.has(f.comoCliente));
  const clientes = new Set(fortes.map(f => +f.cliente));
  await contaDosIrmaos(filhos, lista, ctx, fortes, clientes);
  if (fortes.length < 2 || clientes.size !== 1) return;
  const cod = [...clientes][0];
  const cli = ctx.cadastro && ctx.cadastro.porCod && ctx.cadastro.porCod.get(cod);
  if (!cli || !cli.razao) return;
  const pasta = String(cod).padStart(4, '0') + ' - ' + cli.razao;
  for (let i = 0; i < filhos.length; i++) {
    const f = filhos[i], m = lista[i];
    if (f.acao !== 'NAO_IDENTIFICADO' || f.motivo !== 'CLIENTE_NAO_LOCALIZADO' || f.cliente != null || !m || !m.buffer) continue;
    let novo;
    try { novo = await decidirUm(f.nome, pasta + '\\' + f.rel, m.buffer, ctx); } catch (e) { continue; }
    if (novo.acao !== 'ARQUIVAR' || +novo.cliente !== cod) continue;
    novo.rel = f.rel;
    novo.comoCliente = 'irmaos';
    novo.evidencias = (novo.evidencias || []).concat('o cliente ' + cod + ' pelos irmãos do zip: ' + fortes.length + ' arquivos do mesmo zip acharam o cliente ' + cod + ' por prova forte (' + [...new Set(fortes.map(x => x.comoCliente))].join(', ') + ') e nenhum achou outro (Vitor, 05/11/2026)');
    filhos[i] = novo;
  }
}
/**
 * (25/11/2026) A conta em dois clientes do cadastro (quase sempre a que o robô aprendeu de um extrato posto na pasta errada) e os irmãos do zip:
 * o zip de movimento de um cliente trazia o OFX e o extrato de uma conta que o cadastro tem em dois clientes, e trazia também os comprovantes da
 * mesma conta com o CNPJ de um deles (arquivados nele); o OFX e o extrato ficavam "Duas empresas possíveis". Quando, dos clientes possíveis da
 * conta, só UM aparece entre os irmãos decididos por prova forte (os outros clientes possíveis não aparecem), o membro é decidido de novo como
 * se estivesse na pasta desse cliente (a pasta de origem desempata a conta em dois clientes); vale só se agora ARQUIVA nele. Os irmãos de
 * outros clientes (o mesmo zip trazia documentos de uma terceira empresa) não atrapalham: só contam os que são clientes possíveis da conta.
 */
async function contaDosIrmaos(filhos, lista, ctx, fortes, clientes) {
  for (let i = 0; i < filhos.length; i++) {
    const f = filhos[i], m = lista[i];
    if (f.acao !== 'NAO_IDENTIFICADO' || f.motivo !== 'CLIENTE_AMBIGUO' || !f.contaAmbigua || !Array.isArray(f.candidatos) || f.candidatos.length < 2 || !m || !m.buffer) continue;
    const nosIrmaos = f.candidatos.map(Number).filter(c => clientes.has(c));
    if (nosIrmaos.length !== 1) continue;
    const cod = nosIrmaos[0];
    const cli = ctx.cadastro && ctx.cadastro.porCod && ctx.cadastro.porCod.get(cod);
    if (!cli || !cli.razao) continue;
    let novo;
    try { novo = await decidirUm(f.nome, String(cod).padStart(4, '0') + ' - ' + cli.razao + '\\' + f.rel, m.buffer, ctx); } catch (e) { continue; }
    // a cópia idêntica no mesmo zip ("Extrato… (22).ofx" e "(32).ofx") sai como já arquivada neste lote: também vale
    if (!['ARQUIVAR', 'JA_ARQUIVADO'].includes(novo.acao) || +novo.cliente !== cod) continue;
    const provas = fortes.filter(x => +x.cliente === cod);
    novo.rel = f.rel;
    novo.comoCliente = 'irmaos';
    novo.evidencias = (novo.evidencias || []).concat('a conta está em ' + f.candidatos.length + ' clientes do cadastro (' + f.candidatos.join(', ') + '); no mesmo zip, ' + provas.length + ' arquivo(s) acharam o cliente ' + cod + ' por prova forte (' + [...new Set(provas.map(x => x.comoCliente))].join(', ') + ') e nenhum achou ' + f.candidatos.filter(c => +c !== cod).join(', ') + ': a ' + cod + ' (25/11/2026; corrigir a conta errada no Cadastro)');
    filhos[i] = novo;
  }
}
async function decidirUm(nome, rel, buffer, ctx, pronta) {
  const entrada = pronta || await montarEntrada(nome, rel, buffer);
  // o escaneado que o contínuo mandou para a fila do OCR: nada decidido agora (volta no lote do OCR)
  if (entrada.precisaOcr) return { rel, nome, hash: entrada.hash, acao: 'AGUARDANDO_OCR', motivo: 'ESCANEADO_NA_FILA_DO_OCR', confianca: 0, evidencias: [], copias: [] };
  // a foto (10/11/2026: "o arquivador vai IGNORAR fotos"): nem as regras; a solta nem chega aqui (a varredura pula), a de dentro de
  // um compactado fica de fora dele (não é extraída). Só a escolha do admin no site (o "Arquivar em…") ainda arquiva uma foto.
  const foto = R.ehFoto(nome) && !(ctx.manual && ctx.manual[rel]);
  let d = foto ? { acao: 'IGNORAR', motivo: 'FOTO', confianca: 1, evidencias: ['foto: o arquivador ignora, fica onde chegou (10/11/2026)'] }
    : ctx.manual && ctx.manual[rel] ? require('./arquivador-manual').decidirManual(entrada, ctx, ctx.manual[rel]) : semArquivarSemLeitura(entrada, R.decidir(entrada, ctx));
  // a migração (23/10/2026): o que o conteúdo não decidiu, a pasta de origem pode decidir (o mapa da migração)
  if (!(ctx.manual && ctx.manual[rel]) && d.acao === 'NAO_IDENTIFICADO') { try { const m = require('./arquivador-migracao').decidir(entrada, ctx, d); if (m) d = m; } catch (e) { d.evidencias = (d.evidencias || []).concat('mapa da migração: ' + e.message); } }
  // a pasta de trabalho do escritório (31/12/2026): a conferência fiscal, as notas, as guias e as contas do mês que nem o conteúdo nem o mapa decidiram
  if (!(ctx.manual && ctx.manual[rel]) && d.acao === 'NAO_IDENTIFICADO') { try { d = require('./arquivador-pasta-de-trabalho').decidir(entrada, ctx, d) || d; } catch (e) { d.evidencias = (d.evidencias || []).concat('pasta de trabalho: ' + e.message); } }
  // a leva única dos NÃO IDENTIFICADOS (22/12/2026): sem tipo e com o cliente certo, CONTÁBIL\OUTROS DOCUMENTOS\ANO
  if (ctx.ultimoRecurso && d.acao === 'NAO_IDENTIFICADO' && !(ctx.manual && ctx.manual[rel])) d = R.ultimoRecurso(entrada, ctx, d) || d;
  // (28/12/2026) o produtor rural que não está no Cadastro: a pasta só deles, fora das pastas de cliente
  if (d.acao === 'NAO_IDENTIFICADO' && !(ctx.manual && ctx.manual[rel])) d = R.produtorSemCadastro(entrada, ctx, d) || d;
  // a imagem que nem as regras nem o mapa decidiram, depois do OCR: DESCARTAR (Vitor, 28/10/2026)
  if (!(ctx.manual && ctx.manual[rel])) d = R.descarteDaImagem(entrada, d);
  if (!(ctx.manual && ctx.manual[rel])) d = fotoRepetida(entrada, d, ctx, rel);
  if (d.acao === 'ARQUIVAR' && d.foraDoCadastro) d.raiz = path.join(path.dirname(ctx.clientes), R.PASTA_SEM_CADASTRO);
  else if (d.acao === 'ARQUIVAR') { d.raiz = raizDoAno(ctx.clientes, d.anoRaiz); for (const cp of d.copias || []) cp.raiz = raizDoAno(ctx.clientes, cp.anoRaiz || d.anoRaiz); }
  if (d.acao === 'ARQUIVAR') pastaDoFornecedorQueJaExiste(d, ctx);
  if (d.acao === 'ARQUIVAR' && d.documentoPessoal) pastaDeDocumentosQueJaExiste(d, ctx);
  const item = { rel, nome, hash: entrada.hash, decididoPor: d.decididoPor || null, acao: d.acao, motivo: d.motivo || null, codigo: d.codigo || null, confianca: d.confianca, tipo: d.tipo || null, setor: d.setor || null,
    cliente: d.cliente || null, clienteNome: d.clienteNome || null, destinoRelativo: d.destinoRelativo || null, nomeFinal: d.nomeFinal || null, destinoSugerido: d.destinoSugerido || null,
    criarPastaCliente: !!d.criarPastaCliente, pastaCliente: d.pastaCliente || null, evidencias: d.evidencias || [], fonte: d.fonte || null, ocr: entrada.ocr || null, copias: [], chave: d.chave || null,
    anoRaiz: d.anoRaiz || null, raiz: d.raiz || null, pelaMigracao: d.pelaMigracao || null, comoCliente: d.comoCliente || null };
  // (Vitor, 09/11/2026, decisão 6) o banco/conta lido no extrato do cliente que ainda não o tinha no cadastro: o aplicar grava (só em PRODUÇÃO, depois de arquivar)
  if (d.acao === 'ARQUIVAR' && d.cadastrarBanco) item.cadastrarBanco = d.cadastrarBanco;
  // (25/11/2026) a conta em dois clientes do cadastro: os clientes possíveis vão junto, para os irmãos do zip desempatarem (contaDosIrmaos)
  if (d.acao === 'NAO_IDENTIFICADO' && d.contaAmbigua) { item.contaAmbigua = true; item.candidatos = Array.isArray(d.candidatos) ? d.candidatos.slice() : null; }
  if (d.acao === 'AGUARDANDO_ORIGINAL') item._buffer = buffer;   // para decidir de novo quando o original aparecer
  if (entrada.erroLeitura) item.evidencias.push('leitura do PDF: ' + entrada.erroLeitura);
  // (09/11/2026) o OCR que falhou fica anotado só neste arquivo; o reprocesso não o dá por decidido e lê de novo na próxima rodada
  if (entrada.ocr && entrada.ocr.erro) item.evidencias.push('OCR falhou neste arquivo (' + entrada.ocr.erro + '): lê de novo na próxima rodada');
  if (d.acao === 'ARQUIVAR') {
    if (buffer) (ctx.tamanhos || (ctx.tamanhos = new Map())).set(entrada.hash, buffer.length);
    const hx = conteudoIgual(nome, buffer);
    if (hx) item.conteudoXml = hx;
    const c = conferirDestino(d, entrada.hash, ctx, false, hx);
    item.situacaoDestino = c.situacao;
    item.nomeFinal = c.nomeFinal;
    item.onde = c.onde;
    if (c.nomeFinal !== d.nomeFinal && c.situacao === 'NOVO') item.evidencias.push('nome ocupado por outro conteúdo: numerado (Dicionário §2, E402)');
    // a mesma peça em outro cliente (NFS-e de honorários da Nilma: também no tomador)
    for (const cp of d.copias || []) {
      const cc = conferirDestino({ destinoRelativo: cp.destinoRelativo, nomeFinal: cp.nomeFinal, raiz: cp.raiz }, entrada.hash, ctx, true, hx);
      item.copias.push(Object.assign({}, cp, { situacao: cc.situacao, nomeFinal: cc.nomeFinal, onde: cc.onde }));
    }
    const faltaAlgo = c.situacao === 'NOVO' || item.copias.some(cp => cp.situacao === 'NOVO');
    if (!faltaAlgo) { item.acao = 'JA_ARQUIVADO'; item.motivo = 'IDENTICO_JA_ARQUIVADO'; item.codigo = 'E401'; }
    // o índice de chaves cresce na hora (em memória; em PRODUCAO o aplicar grava em chaves.jsonl): um evento do mesmo
    // lote, decidido depois, já acha o original
    // (as cópias também: a nota das duas clientes leva os eventos para as duas)
    if (item.chave && ctx.chaves) for (const o of [item.onde].concat(item.copias.map(cp => cp.onde))) if (o) ctx.chaves.anotar(item.chave, { onde: String(o).replace(/ \(neste lote\)$/, ''), raiz: ctx.clientes, fonte: 'decisão' }, false);
  }
  return item;
}

/**
 * Os eventos AGUARDANDO_ORIGINAL (23/10/2026): primeiro, o original pode ter vindo neste mesmo lote (decidido depois do
 * evento): decide de novo pelo índice. Depois, os que já esperaram o bastante (opcoes.esperaVencida(rel do arquivo na
 * origem); sem a função, todos — execução avulsa, reprocessamento de NÃO IDENTIFICADOS) vão ao SIEG pela chave
 * (opcoes.buscaSieg, com limite por dia). O SIEG achou: o cliente do original decide o do evento. Não achou (ou o SIEG
 * está desligado): NAO_IDENTIFICADO "evento sem o documento original", com a chave. Ficou sem resposta (limite do dia):
 * continua esperando.
 */
async function resolverEsperas(itens, opcoes, ctx) {
  const esperando = [];
  const juntar = (lista, i, top) => { const it = lista[i]; if (it.acao === 'AGUARDANDO_ORIGINAL') esperando.push({ lista, i, top }); };
  itens.forEach((it, i) => { juntar(itens, i, it.rel); (it.filhos || []).forEach((f, j) => juntar(it.filhos, j, it.rel)); });
  if (!esperando.length) return;
  const redecidir = async (e, extra) => {
    const velho = e.lista[e.i];
    const novo = await decidirUm(velho.nome, velho.rel, velho._buffer, ctx);
    if (extra) novo.evidencias.push(extra);
    if (velho.tamanho) novo.tamanho = velho.tamanho;
    e.lista[e.i] = novo;
    return novo;
  };
  const vencidas = [];
  for (const e of esperando) {
    const it = e.lista[e.i];
    // o original pode ter vindo neste lote (decidido depois do evento): decide de novo; se ainda espera, segue abaixo
    if (ctx.chaves && ctx.chaves.achar(it.chave).length && (await redecidir(e, 'o índice de chaves mudou neste lote: decidido de novo')).acao !== 'AGUARDANDO_ORIGINAL') continue;
    if (!opcoes.esperaVencida || opcoes.esperaVencida(e.top)) vencidas.push(e);
  }
  if (!vencidas.length) return;
  const busca = opcoes.buscaSieg || null;
  let achados = new Map();
  if (busca && busca.ligado) {
    try { achados = await busca.buscar(vencidas.map(e => e.lista[e.i].chave)); }
    catch (err) { (opcoes.log || (() => {}))('SIEG por chave: ' + err.message); }
  }
  for (const e of vencidas) {
    const it = e.lista[e.i];
    const xml = achados.get(it.chave);
    if (xml) {
      // o original veio do SIEG: decide o original (com a mesma subpasta de origem do evento) para achar o cliente
      const orig = R.decidir({ nome: it.chave + '.xml', rel: it.rel, xml, hash: '' }, ctx);
      if (orig.acao === 'ARQUIVAR' && orig.cliente != null) {
        // o original pode ir para mais de um cliente (regra das duas clientes): o evento segue todos
        for (const c of [orig.cliente].concat((orig.copias || []).map(x => x.cliente))) ctx.chaves.anotar(it.chave, { cliente: c, de: 'outro', fonte: 'SIEG' }, false);
        const novo = await redecidir(e, 'documento original baixado do SIEG pela chave ' + it.chave + ' (cliente ' + orig.cliente + ')');
        novo.viaSieg = true;
        continue;
      }
      // o original também é ambíguo (ex.: nota entre a matriz e a filial, as duas clientes): o motivo é o dele
      const ambiguo = orig.motivo === 'CLIENTE_AMBIGUO';
      Object.assign(it, { acao: 'NAO_IDENTIFICADO', motivo: ambiguo ? 'CLIENTE_AMBIGUO' : 'EVENTO_SEM_ORIGINAL', codigo: ambiguo ? 'E102' : 'E103', evidencias: it.evidencias.concat('o SIEG tem o original (chave ' + it.chave + '), mas ele também não identifica o cliente: ' + (orig.motivo || orig.acao) + ((orig.evidencias || []).length ? ' (' + orig.evidencias[orig.evidencias.length - 1] + ')' : '')) });
      continue;
    }
    if (achados.has(it.chave) || !busca || !busca.ligado) {
      Object.assign(it, { acao: 'NAO_IDENTIFICADO', motivo: 'EVENTO_SEM_ORIGINAL', codigo: 'E103', evidencias: it.evidencias.concat(!K.chaveValida(it.chave) ? 'chave da NFS-e nacional (50 dígitos): o SIEG por chave não vale para ela' : busca && busca.ligado ? 'o SIEG não tem o documento original desta chave' : 'SIEG por chave desligado' + (busca && busca.motivo ? ' (' + busca.motivo + ')' : '')) });
      continue;
    }
    it.evidencias.push('o SIEG não respondeu por esta chave hoje (limite do dia ou erro): tenta de novo');
    if (!opcoes.esperaVencida) Object.assign(it, { acao: 'NAO_IDENTIFICADO', motivo: 'EVENTO_SEM_ORIGINAL', codigo: 'E103', semRespostaDoSieg: true });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// PRODUCAO: copiar, conferir, registrar, tirar da origem (quarentena própria, nunca apaga)
// ---------------------------------------------------------------------------------------------------------------------
/**
 * opcoes.tiposProducao: só os itens desses tipos são aplicados (prefixo do tipo: 'XML' pega todos os XML; 'NFC-e PDF'…);
 *   os outros ficam na origem, intocados, para a rotina antiga (produção por etapas). Sem a lista: todos.
 * opcoes.moverNaoIdentificados: false (padrão enquanto a rotina antiga roda) deixa o não identificado na origem.
 * opcoes.painel: o módulo painel.js (atividade "Arquivou X em Y", pasta de cliente criada).
 */
async function aplicar(res, opcoes, ctx) {
  const X = require('./anexar');   // os registros ficam abertos durante o lote (30/12/2026)
  X.segurar();
  try { return await aplicarLote(res, opcoes, ctx); } finally { X.soltar(); }
}
async function aplicarLote(res, opcoes, ctx) {
  const dia = dois(new Date().getDate()) + '-' + dois(new Date().getMonth() + 1) + '-' + new Date().getFullYear();
  const quarentena = path.join(opcoes.controle, 'QUARENTENA', dia);
  // a subpasta de NÃO IDENTIFICADOS: a da execução, ou a que o modo contínuo passa (uma por dia, não uma por lote)
  // a entrada local (origensExtras) manda os não identificados para o NÃO IDENTIFICADOS do G: (opcoes.raizNaoIdentificados)
  const ni = path.join(opcoes.raizNaoIdentificados || opcoes.origem, NAO_IDENTIFICADOS, opcoes.pastaNaoIdentificados || res.id.replace(/^EXEC-/, ''));
  const manifesto = path.join(opcoes.controle, 'MANIFESTO', 'manifesto.jsonl');
  const painel = opcoes.painel || null;
  const permitido = it => !opcoes.tiposProducao || opcoes.tiposProducao.includes('todos') || opcoes.tiposProducao.some(t => String(it.tipo || '').startsWith(t));
  fs.mkdirSync(path.dirname(manifesto), { recursive: true });
  const linha = (arq, o, varias) => { require('./anexar').anexar(arq, (varias || [o]).map(x => JSON.stringify(x)).join('\n') + '\n'); };
  const existeJa = async p => { try { await fs.promises.access(p); return true; } catch (e) { return false; } };
  // o nome escolhido fica reservado: dois ao mesmo tempo viam o mesmo nome livre e o segundo dava "EEXIST" (22/12/2026)
  const escolhidos = new Set();
  const semSobrescrever = async (alvo) => {
    const ext = path.extname(alvo), base = alvo.slice(0, alvo.length - ext.length);
    for (let k = 0, p = alvo; ; p = base + ' (' + (++k) + ')' + ext) {
      const chave = p.toLowerCase();
      if (escolhidos.has(chave)) continue;
      escolhidos.add(chave);
      if (!(await existeJa(p))) return p;
    }
  };
  // o mesmo disco (o G: para o G:): mover é trocar de pasta; entre discos, gravar o conteúdo
  const raizDe = p => path.parse(path.resolve(p)).root.toLowerCase();
  const mesmoDisco = (a, b) => raizDe(a) === raizDe(b);
  // opcoes.mover (30/12/2026): direto no Google (mover-pelo-google.js); false = não deu por lá, vai pelo G:
  const trocarDeLugar = async (de, para) => { if (!opcoes.mover || !(await opcoes.mover(de, para))) await fs.promises.rename(de, para); };
  /** Move sem sobrescrever: o rename no mesmo disco; entre discos, copia, confere o hash e só então tira o original. */
  const moverSeguro = async (de, para) => {
    if (mesmoDisco(de, para)) { if (await existeJa(para)) throw new Error('o destino já existe: ' + para); await trocarDeLugar(de, para); return; }
    const buf = await fs.promises.readFile(de);
    await fs.promises.writeFile(para, buf, { flag: 'wx' });
    if (sha(await fs.promises.readFile(para)) !== sha(buf)) { try { await fs.promises.unlink(para); } catch (x) { /* fica a cópia ruim */ } throw new Error('a cópia para ' + para + ' não conferiu; o original ficou'); }
    await fs.promises.unlink(de);
  };
  const linhasNi = [];
  /** O de dentro de um .zip tentado de novo: a cópia igual que a tentativa anterior já deixou em NÃO IDENTIFICADOS, ou null. */
  const jaNoNi = async (it, buffer) => {
    const alvo = path.join(ni, it.rel), ext = path.extname(alvo), base = alvo.slice(0, alvo.length - ext.length);
    for (let k = 0, p = alvo; await existeJa(p); p = base + ' (' + (++k) + ')' + ext) {
      if ((await fs.promises.stat(p)).size === buffer.length && (await fs.promises.readFile(p)).equals(buffer)) return p;
    }
    return null;
  };
  const moverParaNi = async (it, buffer) => {
    const antes = buffer ? await jaNoNi(it, buffer) : null;
    if (antes) { it.movidoPara = antes; return; }
    const alvo = await semSobrescrever(path.join(ni, it.rel));
    linhasNi.push(Object.assign({ arquivo: path.basename(alvo), caminho_relativo: path.dirname(it.rel), status: 'NAO_IDENTIFICADO', motivo: it.motivo, cliente_tentativa: it.cliente, confianca: it.confianca, id_execucao: res.id, timestamp: new Date().toISOString() }, it.chave ? { chave: it.chave } : {}));
    await fs.promises.mkdir(path.dirname(alvo), { recursive: true });
    if (buffer) await fs.promises.writeFile(alvo, buffer, { flag: 'wx' }); else await moverSeguro(path.join(opcoes.origem, it.rel), alvo);
    it.movidoPara = alvo;
  };
  /** A linha do manifesto, o índice de chaves, o índice de conteúdo e o painel de um arquivo que chegou ao destino. */
  const registrarNoDestino = (it, alvo, cliente, pastaCliente, novaPasta, movido) => {
    linha(manifesto, Object.assign({ hash_origem: it.hash, hash_original: it.hashPai || it.hash, nome_original: it.nome, destino_final: path.dirname(alvo), nome_final: path.basename(alvo), id_execucao: res.id, timestamp: new Date().toISOString(), pai_completo: !it.hashPai, confianca: it.confianca, tipo: it.tipo, cliente, pasta_cliente_criada: novaPasta }, it.chave ? { chave: it.chave } : {}, it.conteudoXml ? { conteudo_xml: it.conteudoXml } : {}, movido ? { movido: true, origem: it.rel } : {}, it.decididoPor ? { decidido_por: it.decididoPor } : {}));
    if (it.chave && ctx.chaves) ctx.chaves.anotar(it.chave, { onde: alvo, raiz: opcoes.clientes, fonte: 'arquivou' }, true);
    if (ctx.conteudos) ctx.conteudos.anotar([it.hash, it.conteudoXml], alvo);
    if (novaPasta && painel) painel.atividade('arquivamento', 'Criou a pasta do cliente ' + pastaCliente, 'CNPJ do documento conferido com o cadastro · ' + it.nome);
    if (painel) painel.atividade('arquivamento', 'Arquivou ' + it.nome + ' em ' + (pastaCliente || ''), path.dirname(alvo).replace(path.dirname(opcoes.clientes), '').replace(/^\\/, '') + '\\' + path.basename(alvo));
  };
  // a pasta do cliente que nasce (na raiz do ano do destino: G:\Meu Drive\<AAAA>\<cód> - <nome>)
  const pastaNova = async (alvo, pastaCliente, criar) => {
    if (!criar || !pastaCliente) return false;
    const a = String(alvo), i = a.toLowerCase().indexOf('\\' + pastaCliente.toLowerCase() + '\\');
    const raiz = i >= 0 ? a.slice(0, i + 1 + pastaCliente.length) : path.join(opcoes.clientes, pastaCliente);
    return !(await existeJa(raiz));
  };
  /** Grava uma cópia num destino (uma das cópias, o de dentro de um .zip, a origem em outro disco): confere o hash. */
  const gravar = async (it, buffer, alvo, cliente, pastaCliente, criar) => {
    const novaPasta = await pastaNova(alvo, pastaCliente, criar);
    await fs.promises.mkdir(path.dirname(alvo), { recursive: true });
    await fs.promises.writeFile(alvo, buffer, { flag: 'wx' });              // 'wx': falha se já existir — nunca sobrescreve
    if (sha(await fs.promises.readFile(alvo)) !== it.hash) throw new Error('hash não confere depois da cópia: ' + alvo);
    registrarNoDestino(it, alvo, cliente, pastaCliente, novaPasta, false);
  };
  /** O original ainda é o que foi lido (o tamanho e a data da varredura; sem reler o conteúdo). */
  const igualAoLido = async (it, de) => {
    const st = await fs.promises.stat(de);
    const m = opcoes.marcas && opcoes.marcas.get ? opcoes.marcas.get(it.rel) : null;
    if ((it.tamanho != null && st.size !== it.tamanho) || (m && (st.size !== m.tam || Math.round(st.mtimeMs) !== Math.round(m.mtime)))) throw new Error('o original mudou durante a execução: ' + it.rel);
  };
  /** O original vai para o destino principal por rename (o G: do Drive: sem baixar nem subir de novo). Nunca sobrescreve. */
  const moverParaODestino = async (it) => {
    const de = path.join(opcoes.origem, it.rel), alvo = it.onde;
    await igualAoLido(it, de);
    const novaPasta = await pastaNova(alvo, it.pastaCliente, it.criarPastaCliente);
    await fs.promises.mkdir(path.dirname(alvo), { recursive: true });
    if (await existeJa(alvo)) throw new Error('o destino apareceu no meio da execução: ' + alvo + ' (o original ficou)');
    await trocarDeLugar(de, alvo);
    it.gravadoEm = alvo; it.movido = true;
    registrarNoDestino(it, alvo, it.cliente, it.pastaCliente, novaPasta, true);
  };
  const paraQuarentena = async (it, buf) => {
    const de = path.join(opcoes.origem, it.rel);
    // o conteúdo lido na decisão (ou relido): o hash confere e o arquivo na origem continua o mesmo
    const b = buf || it._buf || await fs.promises.readFile(de);
    if (sha(b) !== it.hash) throw new Error('o original mudou durante a execução: ' + it.rel);
    await igualAoLido(it, de);
    const alvo = await semSobrescrever(path.join(quarentena, it.rel));
    linha(path.join(quarentena, '_quarentena.jsonl'), { hash_original: it.hash, arquivo_original_caminho: it.rel, destino_final: it.gravadoEm || it.onde || null, id_execucao: res.id, timestamp: new Date().toISOString() });
    await fs.promises.mkdir(path.dirname(alvo), { recursive: true });
    if (mesmoDisco(de, alvo)) { await moverSeguro(de, alvo); return; }
    // G: → C:: grava a cópia do conteúdo já lido, confere e só então tira o original (sem baixar de novo)
    await fs.promises.writeFile(alvo, b, { flag: 'wx' });
    if (sha(await fs.promises.readFile(alvo)) !== it.hash) { try { await fs.promises.unlink(alvo); } catch (x) { /* fica a cópia ruim */ } throw new Error('a cópia para ' + alvo + ' não conferiu; o original ficou'); }
    if (!opcoes.tirar || !(await opcoes.tirar(de))) await fs.promises.unlink(de);
  };
  // 23/10/2026: vários destinos ao mesmo tempo (opcoes.destinosJuntos; o contínuo dá menos quando o Drive está lento). Os
  // destinos já foram reservados na decisão (nenhum par de arquivos disputa o mesmo nome)
  const juntos = Math.max(1, +opcoes.destinosJuntos || 6);
  const MEMBROS_JUNTOS = Math.max(1, Math.min(4, juntos));   // os de dentro de um compactado (cai junto quando o Drive está lento)
  let proximo = 0;
  const porAcao = {};
  await Promise.all(Array.from({ length: Math.min(juntos, res.itens.length) }, async () => {
    while (proximo < res.itens.length) {
      const it = res.itens[proximo++];
      const t0 = Date.now();
      await aplicarUm(it);
      const k = it.acao === 'ARQUIVAR' ? (it.movido ? 'mover' : 'gravar') : it.acao === 'CONTEINER' ? 'compactado' : it.acao === 'NAO_IDENTIFICADO' ? 'naoIdentificado' : it.acao === 'JA_ARQUIVADO' || it.acao === 'DESCARTAR' ? 'quarentena' : 'outro';
      const e = porAcao[k] || (porAcao[k] = { n: 0, ms: 0 }); e.n++; e.ms += Date.now() - t0;
    }
  }));
  // (Vitor, 09/11/2026, decisão 6) o banco/conta dos extratos arquivados de um banco que o cliente não tinha: entra no cadastro (só acrescenta) com a auditoria
  if (res.modo === 'PRODUCAO' && opcoes.cadastrarBancos !== false) { try { res.bancosCadastrados = await cadastrarBancosDosExtratos(res.itens, opcoes); } catch (e) { (opcoes.log || (() => {}))('cadastro: ' + e.message); } }
  if (linhasNi.length) { try { linha(path.join(ni, '_nao_identificados.jsonl'), null, linhasNi); } catch (e) { (opcoes.log || (() => {}))('não anotei o índice de NÃO IDENTIFICADOS: ' + e.message); } }
  if (res.tempos) { res.tempos.porAcao = porAcao; res.tempos.destinosJuntos = juntos; }
  async function aplicarUm(it) {
    await new Promise(r => setImmediate(r));   // o resto do robô (o ponto, o painel, os ouvintes) não espera o lote
    try {
      if (it.acao === 'CONTEINER') {
        // compactado: só quando todos os de dentro são de tipo liberado (senão fica inteiro para a rotina antiga)
        // a foto de dentro (IGNORAR, 10/11/2026) não é extraída e não segura o compactado: ele vai inteiro para a quarentena, como sempre
        if (!it.filhos.every(f => permitido(f) || f.acao === 'JA_ARQUIVADO' || f.acao === 'IGNORAR')) { it.naoAplicado = 'compactado com tipo ainda em simulação'; return; }
        if (it.filhos.some(f => f.acao === 'AGUARDANDO_ORIGINAL')) { it.naoAplicado = 'compactado com evento esperando o documento original'; return; }
        if (!opcoes.moverNaoIdentificados && it.filhos.some(f => f.acao === 'NAO_IDENTIFICADO' || f.acao === 'FICA')) { it.naoAplicado = 'compactado com não identificado (fica para a rotina antiga)'; return; }
        const buf = await fs.promises.readFile(path.join(opcoes.origem, it.rel));
        const lista = membros(path.basename(it.rel), buf, path.join(opcoes.origem, it.rel));
        const porNome = new Map(lista.map(m => [it.rel + '\\' + m.nome, m.buffer]));
        // 04/11/2026: os de dentro gravam vários ao mesmo tempo (no G: em "transmitir" cada gravação espera o Google; um
        // .zip do SIEG com dezenas de XMLs levava ~200 s um a um). Os destinos já foram reservados na decisão e o 'wx'
        // nunca sobrescreve. Um que falhar não para os outros; o compactado só vai para a quarentena se todos gravaram.
        const fila = it.filhos.slice();
        const erros = [];
        const umFilho = async (f) => {
          f.hashPai = it.hash;
          const b = porNome.get(f.rel);
          if (f.acao === 'ARQUIVAR') {
            if (f.situacaoDestino === 'NOVO') { await gravar(f, b, f.onde, f.cliente, f.pastaCliente, f.criarPastaCliente); f.gravadoEm = f.onde; }
            for (const cp of f.copias || []) if (cp.situacao === 'NOVO') { await gravar(f, b, cp.onde, cp.cliente, cp.pastaCliente, cp.criarPastaCliente); cp.gravadoEm = cp.onde; }
          }
          else if (f.acao === 'NAO_IDENTIFICADO' || f.acao === 'FICA') await moverParaNi(f, b);   // 01 Fase 4b (09/10/2026)
        };
        await Promise.all(Array.from({ length: Math.min(MEMBROS_JUNTOS, fila.length) }, async () => {
          while (fila.length) { const f = fila.shift(); try { await umFilho(f); } catch (e) { f.erro = e.message; erros.push(e); } }
        }));
        if (erros.length) throw erros[0];
        await paraQuarentena(it, buf);
        return;
      }
      if (!permitido(it)) { it.naoAplicado = 'tipo ainda em simulação'; return; }
      if (it.acao === 'ARQUIVAR') {
        const de = path.join(opcoes.origem, it.rel);
        // 23/10/2026: o principal vai por rename quando é o mesmo disco (o G: em streaming: troca de pasta no servidor);
        // as cópias (outro cliente) gravam o conteúdo; a origem em outro disco grava e manda o original para a quarentena
        const renomear = it.situacaoDestino === 'NOVO' && mesmoDisco(de, it.onde);
        const copias = (it.copias || []).filter(cp => cp.situacao === 'NOVO');
        const buf = copias.length || !renomear ? (it._buf || await fs.promises.readFile(de)) : null;
        if (buf && sha(buf) !== it.hash) throw new Error('o original mudou durante a execução: ' + it.rel);
        for (const cp of copias) { await gravar(it, buf, cp.onde, cp.cliente, cp.pastaCliente, cp.criarPastaCliente); cp.gravadoEm = cp.onde; }
        if (renomear) await moverParaODestino(it);
        else {
          if (it.situacaoDestino === 'NOVO') { await gravar(it, buf, it.onde, it.cliente, it.pastaCliente, it.criarPastaCliente); it.gravadoEm = it.onde; }
          await paraQuarentena(it, buf);
        }
      }
      else if (it.acao === 'DESCARTAR') {
        // descarte confirmado (23/10/2026): para a quarentena, nunca apagado; a linha no manifesto diz para onde foi
        await paraQuarentena(it);
        linha(manifesto, { hash_origem: it.hash, hash_original: it.hashPai || it.hash, nome_original: it.nome, destino_final: path.join(quarentena, path.dirname(it.rel)), nome_final: path.basename(it.rel), id_execucao: res.id, timestamp: new Date().toISOString(), pai_completo: !it.hashPai, confianca: 1, tipo: 'DESCARTE', cliente: null, descarte: true, motivo: (it.evidencias || [])[0] || null, decidido_por: it.decididoPor || undefined });
        if (painel) painel.atividade('arquivamento', 'Descartou ' + it.nome + ' (quarentena)', (it.evidencias || [])[0] || '');
      }
      else if (it.acao === 'JA_ARQUIVADO') { await paraQuarentena(it); if (it.chave && ctx.chaves && it.onde) ctx.chaves.anotar(it.chave, { onde: it.onde, raiz: opcoes.clientes, fonte: 'já arquivado' }, true); }
      else if (it.acao === 'NAO_IDENTIFICADO' && opcoes.moverNaoIdentificados) await moverParaNi(it);
    } catch (e) {
      // o ENOENT de um arquivo da ORIGEM (stat/unlink/rename: sumiu no meio do caminho, alguém tirou da pasta) é "saiu da pasta", não erro (07/11/2026)
      if (e && e.code === 'ENOENT' && !fs.existsSync(path.join(opcoes.origem, it.dentroDe || it.rel))) {
        it.acaoAntes = it.acao; if (it.acao !== 'CONTEINER') it.acao = 'FICA'; it.motivo = 'SAIU_DA_PASTA'; it.sumiu = true; it.naoAplicado = 'o arquivo saiu da pasta antes de ser arquivado';
        for (const f of it.filhos || []) { if (f.erro) delete f.erro; f.acao = 'FICA'; f.motivo = 'SAIU_DA_PASTA'; f.sumiu = true; }
      } else { it.erro = e.message; if (painel) painel.erro('arquivamento', 'Não consegui arquivar ' + (it.nome || it.rel), e.message); }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// relatório, plano e publicação
// ---------------------------------------------------------------------------------------------------------------------
function planos(res) {
  const out = [];
  for (const it of res.itens) { if (it.acao === 'CONTEINER') { const resumo = {}; it.filhos.forEach(f => { resumo[f.acao] = (resumo[f.acao] || 0) + 1; });
      out.push(Object.assign({}, it, { filhos: undefined, nFilhos: it.filhos.length, resumoFilhos: resumo })); it.filhos.forEach(f => out.push(Object.assign({ dentroDe: it.rel }, f))); } else out.push(it); }
  return out;
}
function relatorioTexto(res) {
  const todos = planos(res).filter(x => x.acao !== 'CONTEINER');
  const conta = {};
  todos.forEach(x => { conta[x.acao] = (conta[x.acao] || 0) + 1; });
  const L = [];
  L.push('ARQUIVADOR NOVO (determinístico, sem o Claude) — ' + res.id);
  L.push('modo: ' + res.modo + (res.modo === 'SIMULACAO' ? '   (nada foi copiado, movido nem renomeado)' : ''));
  L.push('origem: ' + res.origem + '   itens de origem: ' + res.itens.length + '   documentos (com os de dentro dos compactados): ' + todos.length);
  L.push('');
  for (const [k, v] of Object.entries(conta).sort((a, b) => b[1] - a[1])) L.push('  ' + k + ': ' + v);
  L.push('');
  L.push('=== O QUE FARIA, ARQUIVO A ARQUIVO ===');
  for (const x of planos(res)) {
    if (x.acao === 'CONTEINER') { const r = x.resumoFilhos || {}; const pendentes = (r.NAO_IDENTIFICADO || 0) + (r.FICA || 0);
      L.push('CONTEINER: ' + x.rel + ' -> ' + x.nFilhos + ' arquivo(s) dentro ' + JSON.stringify(r) + (pendentes ? ' — sairia da origem com os ' + pendentes + ' não resolvido(s) copiados para NÃO IDENTIFICADOS (01 Fase 4b)' : ' — todos resolvidos: sairia da origem para a quarentena')); continue; }
    const conf = x.confianca != null ? ' [' + Math.round(x.confianca * 100) + '%]' : '';
    if (x.acao === 'ARQUIVAR') { L.push('ARQUIVAR: ' + x.rel + ' -> ' + (x.situacaoDestino === 'NOVO' ? x.onde : '(já está em ' + x.onde + ')') + conf + (x.criarPastaCliente ? ' [pasta de cliente nova]' : '')); (x.copias || []).forEach(cp => L.push('   + cópia: ' + (cp.situacao === 'NOVO' ? cp.onde : '(já está em ' + cp.onde + ')') + (cp.criarPastaCliente ? ' [pasta de cliente nova]' : ''))); }
    else if (x.acao === 'JA_ARQUIVADO') L.push('JA_ARQUIVADO_ANTERIORMENTE: ' + x.rel + ' -> ' + x.onde);
    else if (x.acao === 'NAO_IDENTIFICADO') L.push('NAO_IDENTIFICADO: ' + x.rel + ' -> (' + x.motivo + ')' + conf + (x.destinoSugerido ? ' sugestão: ' + x.destinoSugerido : ''));
    else L.push(x.acao + ': ' + x.rel + ' -> (' + x.motivo + ')');
  }
  return L.join('\n') + '\n';
}
function gravarRegistros(res, opcoes) {
  const d = new Date(res.em);
  const pasta = path.join(opcoes.controle, 'LOGS', d.getFullYear() + '-' + dois(d.getMonth() + 1), dois(d.getDate()));
  fs.mkdirSync(pasta, { recursive: true });
  res.relatorio = path.join(pasta, res.id + '.txt');
  res.plano = path.join(pasta, res.id + '.jsonl');
  fs.writeFileSync(res.relatorio, relatorioTexto(res));
  fs.writeFileSync(res.plano, planos(res).map(x => JSON.stringify(Object.assign({}, x, { filhos: undefined }))).join('\n') + '\n');
}
/** Mesmo formato que o arquivador.js publica (arquivo-manifesto.montarExecucao): a aba Arquivo do nads lê sem mudar nada. */
async function publicar(res, opcoes) {
  const man = require('./arquivo-manifesto');
  const arquivos = planos(res).filter(x => x.acao === 'ARQUIVAR').map(x => {
    const p = man.destinoPorPartes(path.dirname(x.onde));
    return { original: x.nome, final: x.nomeFinal, codigo: p.codigo, cliente: p.cliente, subpasta: p.subpasta };
  });
  const qual = { naoIdentificados: planos(res).filter(x => x.acao === 'NAO_IDENTIFICADO').length, alerta: null, pais: res.itens.length };
  const { resumo, detalhe } = man.montarExecucao(res.id, arquivos, qual, fs.readFileSync(res.relatorio, 'utf8'), Date.now());
  resumo.publicadoEm = new Date().toISOString();
  resumo.origemRobo = 'arquivador-novo';
  const db = require('./firestore-client').getDb('entregas-2e5e2');
  const ref = db.collection('arquivamentos').doc(res.id);
  await ref.set(resumo, { merge: true });
  await ref.collection('detalhe').doc('tudo').set(detalhe, { merge: true });
}

// ---------------------------------------------------------------------------------------------------------------------
// reprocessar NÃO IDENTIFICADOS (23/10/2026: índice de chaves, SIEG pela chave, HELLO 545 no cadastro)
// ---------------------------------------------------------------------------------------------------------------------
const HELLO = new Set([544, 545, 564]);
/** Os arquivos de NÃO IDENTIFICADOS (todas as subpastas), sem os índices "_nao_identificados.jsonl". */
function arquivosDosNaoIdentificados(pastaNi) {
  const out = [];
  (function andar(d, rel) {
    let lista = [];
    try { lista = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of lista) {
      const r = rel ? rel + '\\' + e.name : e.name;
      if (e.isDirectory()) andar(path.join(d, e.name), r);
      else if (!/^_/.test(e.name) && !/^~\$|\.tmp$/i.test(e.name) && !R.ehFoto(e.name)) out.push(r);   // a foto: ignorada (10/11/2026)
    }
  })(pastaNi, '');
  return out.sort();
}
/**
 * A versão das regras: o começo do sha256 dos arquivos que decidem (arquivador-regras, arquivador-novo, arquivador-migracao).
 * Muda quando as regras mudam: dispara o reprocesso automático dos NÃO IDENTIFICADOS (reprocesso-pedido.js) e é o carimbo do
 * "já decidido com estas regras" (reprocessar-ni.js, 07/11/2026).
 */
function versaoDasRegras() {
  const h = require('crypto').createHash('sha256');
  for (const f of ['arquivador-regras.js', 'arquivador-novo.js', 'arquivador-migracao.js', 'arquivador-pasta-de-trabalho.js']) { try { h.update(fs.readFileSync(path.join(__dirname, f))); } catch (e) { /* segue */ } }
  return h.digest('hex').slice(0, 16);
}
/** Por onde cada documento sairia: chave (índice), sieg, hello (544/545/564), outros, ja, ou o motivo de ficar. */
function rotaDoReprocesso(x) {
  if (x.erro) return 'erro';
  if (x.acao === 'JA_ARQUIVADO') return 'ja arquivado';
  if (x.acao === 'DESCARTAR') return 'descarte';
  if (x.acao === 'ARQUIVAR') return x.viaSieg ? 'sieg' : /índice de chaves/.test(x.fonte || '') ? 'chave' : HELLO.has(+x.cliente) ? 'hello' : 'outros';
  return 'fica: ' + (x.motivo || x.acao);
}
/**
 * Reprocessa G:\Meu Drive\Claudio Secretario\NÃO IDENTIFICADOS (que a varredura normal deixa de fora). SIMULACAO por
 * padrão (nada muda; o SIEG é consultado, com o limite do dia, e a resposta fica guardada). Em PRODUCAO: o que se
 * resolveu vai para o cliente (o original para a quarentena, como sempre); o que fica, fica onde está, e quem mudou de
 * motivo (ex.: EVENTO_SEM_ORIGINAL, com a chave) ganha uma linha nova no _nao_identificados.jsonl da subpasta.
 */
async function reprocessarNaoIdentificados(opcoes) {
  opcoes = Object.assign({ modo: 'SIMULACAO', controle: CONTROLE, clientes: CLIENTES }, opcoes);
  const pastaNi = opcoes.pastaNi || path.join(opcoes.origem || ORIGEM, NAO_IDENTIFICADOS);
  const arquivos = opcoes.arquivos || arquivosDosNaoIdentificados(pastaNi);
  // o motivo de antes de cada arquivo (a última linha do índice da subpasta)
  const antes = new Map();
  for (const sub of new Set(arquivos.map(r => r.split('\\')[0]))) {
    let texto = '';
    try { texto = fs.readFileSync(path.join(pastaNi, sub, '_nao_identificados.jsonl'), 'utf8'); } catch (e) { continue; }
    for (const l of texto.split(/\r?\n/)) { try { const j = JSON.parse(l); antes.set(sub + '\\' + (j.caminho_relativo && j.caminho_relativo !== '.' ? j.caminho_relativo + '\\' : '') + j.arquivo, j.motivo); } catch (e) { /* linha ruim */ } }
  }
  // (Vitor, 09/11/2026, decisão 5) as fotos soltas em NÃO IDENTIFICADOS por conteúdo (a foto repetida vai para a quarentena; a primeira fica)
  let fotosDoNi = opcoes.fotosDoNi || null;
  if (!fotosDoNi) { try { fotosDoNi = indiceDasFotosDoNi(pastaNi); } catch (e) { fotosDoNi = null; } }
  const res = await executar(Object.assign({}, opcoes, { origem: pastaNi, arquivos, fotosDoNi, moverNaoIdentificados: false, tiposProducao: ['todos'], esperaVencida: undefined, registrar: opcoes.registrar !== false }));
  const docs = planos(res).filter(x => x.acao !== 'CONTEINER');
  const porRota = {};
  for (const x of docs) { x.rota = rotaDoReprocesso(x); x.motivoAntes = antes.get(x.dentroDe || x.rel) || null; porRota[x.rota] = (porRota[x.rota] || 0) + 1; }
  if (res.modo === 'PRODUCAO') {
    for (const x of docs) {
      if (x.dentroDe || x.acao !== 'NAO_IDENTIFICADO' || (x.motivo === x.motivoAntes && !x.chave)) continue;
      const sub = x.rel.split('\\')[0], resto = x.rel.split('\\').slice(1);
      const linha = { arquivo: resto[resto.length - 1], caminho_relativo: resto.slice(0, -1).join('\\') || '.', status: 'NAO_IDENTIFICADO', motivo: x.motivo, cliente_tentativa: x.cliente, confianca: x.confianca, id_execucao: res.id, timestamp: new Date().toISOString(), reprocessado: true, motivo_anterior: x.motivoAntes };
      if (x.chave) linha.chave = x.chave;
      try { fs.appendFileSync(path.join(pastaNi, sub, '_nao_identificados.jsonl'), JSON.stringify(linha) + '\n'); } catch (e) { x.erro = 'não gravei o índice de NÃO IDENTIFICADOS: ' + e.message; }
    }
  }
  res.porRota = porRota;
  return res;
}

/** O trabalhador do Tesseract segura o processo vivo: fecha no fim de cada execução (se o OCR foi usado). */
async function encerrarOcr() { const k = require.resolve('./arquivador-ocr'); if (require.cache[k]) await require('./arquivador-ocr').encerrar(); }

module.exports = { clienteDosIrmaos, textoIlegivel,semArquivarSemLeitura, versaoDasRegras,pastaDoFornecedorQueJaExiste, fotoRepetida, indiceDasFotosDoNi, pastaDeDocumentosQueJaExiste, cadastrarBancosDosExtratos, textoDoRtf, ehTedSintegra, reprocessarNaoIdentificados, arquivosDosNaoIdentificados, rotaDoReprocesso, atualizarCadastro, encerrarOcr, executar, aprenderContas, lerContas, varrer, abrirZip, membros, montarEntrada, textoDoPdf, carregarCadastro, indiceDoManifesto, caminhoArquivado, conferirDestino, conteudoXml, conteudoIgual, ehGravacaoDoRobo, raizDoAno, relatorioTexto, planos, CONTROLE };

if (require.main === module) {
  const a = process.argv.slice(2);
  const valor = n => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined; };
  const opcoes = {
    modo: a.includes('--producao') ? 'PRODUCAO' : 'SIMULACAO', confirmo: a.includes('--confirmo'), publicar: a.includes('--publicar'),
    incluirNaoIdentificados: a.includes('--incluir-nao-identificados'), pasta: valor('--pasta'), log: m => console.log(new Date().toLocaleTimeString('pt-BR'), m),
  };
  if (a.includes('--reprocessar-nao-identificados')) {
    // node arquivador-novo.js --reprocessar-nao-identificados [--producao --confirmo] [--sieg-por-dia 200] [--sem-sieg]
    (async () => {
      const db = require('./firestore-client').getDb('entregas-2e5e2');
      await atualizarCadastro({ db, log: opcoes.log });   // a HELLO 545 (e o resto) do Cadastro do nads
      let sieg = null;
      if (!a.includes('--sem-sieg')) { try { sieg = require('./sieg'); } catch (e) { opcoes.log('SIEG: ' + e.message); } }
      const buscaSieg = K.criarBuscaSieg({ controle: CONTROLE, sieg, limiteDia: +(valor('--sieg-por-dia') || 200), log: opcoes.log });
      opcoes.log('SIEG por chave: ' + (buscaSieg.ligado ? 'ligado, ' + buscaSieg.restantesHoje() + ' chamada(s) restantes hoje' : 'desligado (' + buscaSieg.motivo + ')'));
      const r = await reprocessarNaoIdentificados(Object.assign({}, opcoes, { buscaSieg }));
      console.log(r.id, JSON.stringify(r.porRota));
      console.log('chamadas ao SIEG hoje:', buscaSieg.chamadasHoje());
      console.log('relatório:', r.relatorio, '· plano:', r.plano);
      await encerrarOcr();
      process.exit(0);
    })().catch(e => { console.error('erro:', e.stack); process.exit(1); });
    return;
  }
  if (a.includes('--aprender-contas')) {
    aprenderContas({ log: opcoes.log }).then(idx => console.log('contas aprendidas:', Object.keys(idx).length)).catch(e => { console.error('erro:', e.message); process.exit(1); });
    return;
  }
  executar(opcoes).then(r => {
    const t = planos(r).filter(x => x.acao !== 'CONTEINER');
    const c = {}; t.forEach(x => { c[x.acao] = (c[x.acao] || 0) + 1; });
    console.log(r.id, JSON.stringify(c));
    console.log('relatório:', r.relatorio);
    console.log('plano:', r.plano);
  }).catch(e => { console.error('erro:', e.message); process.exit(1); });
}
