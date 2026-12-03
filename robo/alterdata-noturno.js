// O Balancete e o Razão do Alterdata do nads (02/12/2026), gerados de madrugada a partir do backup do banco. Processo
// PRÓPRIO, de uma tarefa agendada do NILMA-SERVER: não é satélite do arquivador e nada do robô de produção o carrega.
//
//   1. pega o .bcir mais novo (o backup que o Alterdata faz por volta da 00:00 e termina perto das 02:00);
//   2. o pg_restore tira dele SÓ as tabelas das empresas escolhidas, direto para a memória: não sobe Postgres nenhum, não
//      grava dado de cliente em disco e não encosta no banco do Alterdata (o backup é só lido);
//   3. soma o razão gravado (wcont.mv<empresa>), a mesma conta do scripts/alterdata-balancete.mjs: débito negativo,
//      crédito positivo; a sintética é a soma das analíticas de baixo pelo prefixo da classificação;
//   4. grava no Firestore do Entregas, um documento por empresa e mês: balancetesAlterdata/{codigo}_{AAAA-MM}, com as
//      listas em balancetesAlterdata/{id}/partes/{versao}-{contas|lancamentos}-{nnn} ({n, versao, json}). Rodar de novo
//      reescreve; sem mudança nos números, só a data do backup muda.
//
// LGPD: o histórico e o complemento do lançamento NÃO são lidos; CPF que apareça num nome de conta ou documento sai
// mascarado. O log não leva nome de empresa, de conta nem valor.
//
//   node alterdata-noturno.js [--seco] [--empresas 292,300] [--meses 12] [--saida <pasta fora do repositório>]
//     --backup <pasta ou arquivo>   --pg-restore <pg_restore.exe>   --robo <pasta robo, para o banco>
//     --config <json>               { "empresas": [292], "meses": 12 }   (o padrão: alterdata-noturno.json ao lado)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const FORMATO = 'nads-balancete-alterdata';
const COLECAO = 'balancetesAlterdata';
const PROJETO = 'entregas-2e5e2';
const EMPRESAS_PADRAO = [292];   // o piloto de verdade vem do alterdata-noturno.json
const MESES_PADRAO = 12;
const PASTA_PADRAO = 'D:\\ESPELHO BACKUP ALTERDATA\\431197\\ALTERDATA_PACK';
const NOME_DO_BACKUP = /^ALTERDATA_PACK\[(\d{4})\.(\d\d)\.(\d\d)\.(\d\d)\.(\d\d)\.(\d\d)\]\.postgres\.bcir$/i;
const PARADO_HA_MS = 10 * 60 * 1000;     // o arquivo mexido há menos que isso ainda pode estar sendo copiado
const VELHO_DEPOIS_MS = 36 * 36e5;       // backup mais velho que isso: gera, mas avisa
const MAX_PARTE = 700 * 1000;            // bytes do json de cada parte (o documento do Firestore vai até 1 MiB)

// ---------- o backup ----------

/** O backup mais novo (pela data do nome) que já está parado. arquivos: [{ nome, mtimeMs, tamanho }]. */
function escolherBackup(arquivos, agoraMs) {
  const bons = (arquivos || [])
    .map(a => ({ ...a, m: NOME_DO_BACKUP.exec(a.nome) }))
    .filter(a => a.m && a.tamanho > 0 && agoraMs - a.mtimeMs >= PARADO_HA_MS)
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const a = bons[bons.length - 1];
  if (!a) return null;
  const [, ano, mes, dia, h, min, s] = a.m;
  return { nome: a.nome, dia: ano + '-' + mes + '-' + dia, quandoMs: new Date(+ano, +mes - 1, +dia, +h, +min, +s).getTime() };
}

function acharBackup(onde, agoraMs) {
  const st = fs.statSync(onde);
  const pasta = st.isDirectory() ? onde : path.dirname(onde);
  const nomes = st.isDirectory() ? fs.readdirSync(onde) : [path.basename(onde)];
  const lista = nomes.filter(n => NOME_DO_BACKUP.test(n)).map(n => { const s = fs.statSync(path.join(pasta, n)); return { nome: n, mtimeMs: s.mtimeMs, tamanho: s.size }; });
  const b = escolherBackup(lista, agoraMs);
  if (!b) throw new Error('não achei backup (.bcir) pronto em ' + onde);
  return { ...b, caminho: path.join(pasta, b.nome) };
}

const cinco = codigo => String(codigo).padStart(5, '0');

/** As linhas do índice do backup (pg_restore -l) com os dados das tabelas que interessam, e as que faltaram. */
function selecionarDoIndice(indice, codigos) {
  const querem = new Set(['wcont.contas', 'wcont.empcont', 'wphd.empresa']);
  for (const c of codigos) { querem.add('wcont.mv' + cinco(c)); querem.add('wcont.lt' + cinco(c)); }
  const linhas = [], achadas = new Set();
  for (const l of String(indice).split(/\r?\n/)) {
    const m = /^\d+; \d+ \d+ TABLE DATA (\S+) (\S+) /.exec(l);
    if (m && querem.has(m[1] + '.' + m[2])) { linhas.push(l); achadas.add(m[1] + '.' + m[2]); }
  }
  return { linhas, faltam: [...querem].filter(t => !achadas.has(t)) };
}

// ---------- o texto do COPY ----------

const ESCAPES = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };
function campo(v) {
  if (v === '\\N') return null;
  return v.indexOf('\\') < 0 ? v : v.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)/g, (_, e) =>
    ESCAPES[e] || (/^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8)) : e.length > 1 ? String.fromCharCode(parseInt(e.slice(1), 16)) : e));
}

/**
 * Lê a saída do pg_restore linha a linha. querem: { 'wcont.contas': { colunas: [...], linha: obj => {} } }. Só as colunas
 * pedidas são lidas (o resto da linha nem vira texto). Devolve { linha(texto), fim() }.
 */
function leitorDoCopy(querem) {
  let atual = null;
  const vistas = new Set();
  return {
    vistas,
    linha(t) {
      if (atual) {
        if (t === '\\.') { atual = null; return; }
        const v = t.split('\t');
        const o = {};
        for (const [nome, i] of atual.indices) o[nome] = campo(v[i]);
        atual.destino.linha(o);
        return;
      }
      const m = /^COPY (\S+) \((.*)\) FROM stdin;$/.exec(t);
      if (!m) return;
      const destino = querem[m[1]];
      if (!destino) { atual = { indices: [], destino: { linha() {} } }; return; }
      const colunas = m[2].split(', ').map(c => c.replace(/^"|"$/g, ''));
      const indices = destino.colunas.map(c => {
        const i = colunas.indexOf(c);
        if (i < 0) throw new Error('a tabela ' + m[1] + ' do backup não tem a coluna ' + c);
        return [c, i];
      });
      vistas.add(m[1]);
      atual = { indices, destino };
    },
    fim() { if (atual) throw new Error('o backup terminou no meio de uma tabela (arquivo cortado?)'); },
  };
}

/** Passa pelo pg_restore os itens do índice, linha a linha. Só leitura; no disco, só a lista de itens. */
async function extrair({ pgRestore, arquivo, itens, querem }) {
  const lista = path.join(os.tmpdir(), 'alterdata-noturno-' + process.pid + '.list');
  fs.writeFileSync(lista, itens.join('\n') + '\n');
  try {
    const filho = spawn(pgRestore, ['-L', lista, '-f', '-', arquivo], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PGCLIENTENCODING: 'UTF8' } });
    let erro = '';
    filho.stderr.on('data', b => { erro = (erro + b).slice(-2000); });
    const saiu = new Promise((ok, falha) => { filho.on('error', falha); filho.on('close', ok); });
    saiu.catch(() => {});
    const leitor = leitorDoCopy(querem);
    try {
      filho.stdout.setEncoding('utf8');
      let resto = '';
      for await (const pedaco of filho.stdout) {
        const linhas = (resto + pedaco).split(/\r?\n/);
        resto = linhas.pop();
        for (const l of linhas) leitor.linha(l);
      }
      if (resto) leitor.linha(resto);
    } catch (e) { filho.kill(); throw e; }
    const codigo = await saiu;
    if (codigo !== 0) throw new Error('o pg_restore saiu com ' + codigo + ': ' + erro.trim().slice(-300));
    leitor.fim();
    return leitor.vistas;
  } finally { fs.rmSync(lista, { force: true }); }
}

/** O índice do backup e o que é de todas as empresas: o plano de cada uma, as contas e os nomes. */
async function abrirBackup({ pgRestore, arquivo, codigos }) {
  const indice = execFileSync(pgRestore, ['-l', arquivo], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  const sel = selecionarDoIndice(indice, []);
  const essenciais = sel.faltam.filter(t => /^wcont\./.test(t));
  if (essenciais.length) throw new Error('o backup não tem ' + essenciais.join(', '));
  const comuns = { planoDe: new Map(), nomeDe: new Map(), contas: [] };
  await extrair({ pgRestore, arquivo, itens: sel.linhas, querem: {
    'wcont.empcont': { colunas: ['idempresa', 'idplanodecontas'], linha: o => comuns.planoDe.set(Number(o.idempresa), Number(o.idplanodecontas)) },
    'wphd.empresa': { colunas: ['cdempresa', 'nmempresa'], linha: o => { const c = Number(o.cdempresa); if (codigos.includes(c)) comuns.nomeDe.set(c, String(o.nmempresa || '').trim()); } },
    'wcont.contas': { colunas: ['idconta', 'idplanodecontas', 'cdclassinterna', 'cdchamada', 'tpconta', 'nmconta'], linha: o => comuns.contas.push(o) },
  } });
  const idsDosPlanos = new Set(codigos.map(c => comuns.planoDe.get(c)));
  comuns.contas = comuns.contas.filter(c => idsDosPlanos.has(Number(c.idplanodecontas)));
  return { pgRestore, arquivo, indice, comuns };
}

/**
 * Junta as linhas do razão: as de antes do primeiro mês viram uma soma por conta (anos de lançamentos não ficam na
 * memória); as dos meses pedidos ficam inteiras.
 */
function juntarRazao(inicio) {
  const antes = new Map(), linhas = [];
  return {
    linha(o) {
      if (String(o.dtlancamento || '').slice(0, 7) >= inicio) { linhas.push(o); return; }
      if (!o.dtlancamento) return;
      antes.set(o.idconta, (antes.get(o.idconta) || 0) + (Number(o.vllancamento) || 0));
    },
    movimentos: () => [...antes].map(([idconta, v]) => ({ idconta, dtlancamento: '0000-00', vllancamento: v })).concat(linhas),
  };
}

/** O razão e os lotes de uma empresa. Devolve os dados dela, no formato do gerarDaEmpresa. */
async function lerEmpresa(backup, codigo, inicio) {
  const mvt = 'wcont.mv' + cinco(codigo), ltt = 'wcont.lt' + cinco(codigo);
  const sel = selecionarDoIndice(backup.indice, [codigo]);
  const itens = sel.linhas.filter(l => l.includes(' wcont mv' + cinco(codigo) + ' ') || l.includes(' wcont lt' + cinco(codigo) + ' '));
  const dados = { ...backup.comuns, mv: new Map(), lotes: new Map() };
  if (sel.faltam.includes(mvt)) return dados;
  const razao = juntarRazao(inicio), lotes = new Map();
  await extrair({ pgRestore: backup.pgRestore, arquivo: backup.arquivo, itens, querem: {
    // o histórico (dshistorico) fica de fora de propósito: pode ter nome de pessoa
    [mvt]: { colunas: ['idmovimento', 'idlote', 'dtlancamento', 'idlotelancamento', 'idconta', 'idcontrapartida', 'vllancamento', 'dsdocumento'], linha: razao.linha },
    [ltt]: { colunas: ['idlote', 'cdchamada'], linha: o => lotes.set(o.idlote, o.cdchamada || '') },
  } });
  dados.mv.set(codigo, razao.movimentos());
  dados.lotes.set(codigo, lotes);
  return dados;
}

// ---------- o balancete e o razão ----------

const centavos = n => Math.round(n * 100) / 100 || 0;
const semCpf = t => String(t || '').replace(/(?<![\d./-])\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g, '***.***.***-**');
const compara = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Os últimos n meses até o do dia do backup, do mais antigo ao mais novo (AAAA-MM). */
function mesesAte(dia, n) {
  const [a, m] = dia.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
}

/**
 * O plano de contas da empresa: [{ id, reduzida, classificador, descricao, analitica }] na ordem da classificação. A tela
 * identifica a conta pelo código reduzido; há plano com conta sem ele (ou com letra, ou repetido): essa sai com o id
 * interno negativo, que não se repete, para o razão de uma não se misturar com o de outra.
 */
function planoDaEmpresa(contas, idPlano) {
  const usados = new Set();
  return contas.filter(c => Number(c.idplanodecontas) === idPlano && c.cdclassinterna)
    .sort((a, b) => compara(a.cdclassinterna, b.cdclassinterna) || Number(a.idconta) - Number(b.idconta))
    .map(c => {
      const id = Number(c.idconta), codigo = String(c.cdchamada || '').trim();
      const reduzida = /^\d+$/.test(codigo) && Number(codigo) > 0 && !usados.has(Number(codigo)) ? Number(codigo) : -id;
      usados.add(reduzida);
      return { id, reduzida, classificador: c.cdclassinterna, descricao: semCpf(String(c.nmconta || '').trim()), analitica: c.tpconta === 'A' };
    });
}

const PLANO_GRANDE = 5000;   // acima disso (o plano comum a várias empresas tem 13 mil contas) as contas zeradas ficam de fora
const temValor = c => !!(c.saldoAnterior || c.debito || c.credito || c.saldoAtual);

/** O balancete de um mês. movimentos: as linhas do razão (uma por conta). */
function balanceteDoMes(plano, movimentos, mes) {
  const porConta = new Map();
  for (const m of movimentos) {
    const quando = String(m.dtlancamento || '').slice(0, 7);
    if (!quando || quando > mes) continue;
    const id = Number(m.idconta), v = Number(m.vllancamento) || 0;
    let s = porConta.get(id);
    if (!s) porConta.set(id, s = [0, 0, 0]);
    if (quando < mes) s[0] += v; else if (v < 0) s[1] += v; else s[2] += v;
  }
  // as somas das analíticas, pela classificação (exata) e por cada prefixo dela (o que a sintética junta)
  const exata = new Map(), abaixo = new Map();
  const somar = (mapa, k, v) => { let s = mapa.get(k); if (!s) mapa.set(k, s = [0, 0, 0]); for (let i = 0; i < 3; i++) s[i] += v[i]; };
  const zero = [0, 0, 0];
  for (const c of plano) {
    if (!c.analitica) continue;
    const v = porConta.get(c.id) || zero;
    somar(exata, c.classificador, v);
    const p = c.classificador.split('.');
    for (let i = 1; i < p.length; i++) somar(abaixo, p.slice(0, i).join('.'), v);
  }
  const idsDoPlano = new Set(plano.map(c => c.id));
  const contas = plano.map(c => {
    // a analítica mostra o que é dela (há classificação repetida no plano: somar pela classificação contaria em dobro)
    const a = (c.analitica ? porConta.get(c.id) : exata.get(c.classificador)) || zero, b = (!c.analitica && abaixo.get(c.classificador)) || zero;
    const [ant, deb, cred] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    return {
      reduzida: c.reduzida, classificador: c.classificador, descricao: c.descricao, tipo: c.analitica ? 1 : 0,
      nivel: c.classificador.split('.').length, inverteSinal: 0,
      saldoAnterior: centavos(ant), debito: centavos(deb), credito: centavos(cred), saldoAtual: centavos(ant + deb + cred),
    };
  });
  const semConta = [...porConta.keys()].filter(id => !idsDoPlano.has(id)).length;
  return { contas: plano.length > PLANO_GRANDE ? contas.filter(temValor) : contas, semConta };
}

/** O razão do mês: as duas linhas de cada lançamento (uma por conta) viram uma, com o débito e o crédito. */
function razaoDoMes(plano, movimentos, lotes, mes) {
  const ladoDe = new Map(plano.map(c => [c.id, { reduzida: c.reduzida, classificador: c.classificador, descricao: c.descricao }]));
  const grupos = new Map();
  for (const m of movimentos) {
    if (String(m.dtlancamento || '').slice(0, 7) !== mes) continue;
    const conta = Number(m.idconta), contra = Number(m.idcontrapartida) || 0, v = Number(m.vllancamento) || 0;
    const chave = [m.idlote, m.idlotelancamento, m.dtlancamento, contra ? '' : m.idmovimento, Math.abs(v),
      contra ? Math.min(conta, contra) : conta, contra ? Math.max(conta, contra) : conta].join('|');
    let g = grupos.get(chave);
    if (!g) grupos.set(chave, g = { deb: [], cred: [] });
    (v < 0 ? g.deb : g.cred).push(m);
  }
  const lancamentos = [];
  for (const g of grupos.values()) {
    const porChave = (a, b) => compara(a.idmovimento, b.idmovimento);
    g.deb.sort(porChave);
    g.cred.sort(porChave);
    // lançamentos idênticos no mesmo número do lote saem um a um, não somem num só
    for (let i = 0; i < Math.max(g.deb.length, g.cred.length); i++) {
      const d = g.deb[i], c = g.cred[i], m = d || c;
      const documento = [d, c].map(x => String((x && x.dsdocumento) || '')).sort(compara)[1];
      lancamentos.push({
        chave: [d, c].filter(Boolean).map(x => x.idmovimento).sort(compara)[0],
        data: String(m.dtlancamento).slice(0, 10),
        debito: (d && ladoDe.get(Number(d.idconta))) || null,
        credito: (c && ladoDe.get(Number(c.idconta))) || null,
        valor: centavos(Math.abs(Number(m.vllancamento) || 0)),
        lote: lotes.get(m.idlote) || '',
        documento: semCpf(documento.trim()),
        historico: 0,
      });
    }
  }
  return lancamentos.sort((a, b) => compara(a.data, b.data) || compara(a.chave, b.chave));
}

/** Confere: a partida dobrada fecha e o razão soma o mesmo que o balancete, conta por conta. */
function conferir(contas, lancamentos) {
  const c100 = n => Math.round(n * 100);
  const doRazao = new Map();
  const somar = (lado, i, v) => { if (!lado) return; let s = doRazao.get(lado.reduzida); if (!s) doRazao.set(lado.reduzida, s = [0, 0]); s[i] += v; };
  for (const l of lancamentos) { somar(l.debito, 0, -c100(l.valor)); somar(l.credito, 1, c100(l.valor)); }
  const analiticas = contas.filter(c => c.tipo === 1);
  const divergentes = analiticas.filter(c => { const s = doRazao.get(c.reduzida) || [0, 0]; return s[0] !== c100(c.debito) || s[1] !== c100(c.credito); }).length;
  const diferenca = analiticas.reduce((s, c) => s + c100(c.debito) + c100(c.credito), 0) / 100;
  return { contas: contas.length, analiticas: analiticas.length, lancamentos: lancamentos.length, diferenca, contasDivergentes: divergentes };
}

/** Os documentos de uma empresa, um por mês, no formato que a tela lê. */
function gerarDaEmpresa(dados, codigo, meses, { geradoEm, origem }) {
  const idPlano = dados.planoDe.get(codigo);
  const mv = dados.mv.get(codigo);
  if (!idPlano) throw new Error('a empresa ' + codigo + ' não tem plano de contas no Contábil');
  if (!mv) throw new Error('a empresa ' + codigo + ' não tem razão no backup (wcont.mv' + cinco(codigo) + ')');
  const plano = planoDaEmpresa(dados.contas, idPlano);
  if (!plano.length) throw new Error('o plano de contas da empresa ' + codigo + ' veio vazio');
  if (!mv.length) throw new Error('o razão da empresa ' + codigo + ' veio vazio');
  return meses.map(competencia => {
    const { contas, semConta } = balanceteDoMes(plano, mv, competencia);
    const lancamentos = razaoDoMes(plano, mv, dados.lotes.get(codigo), competencia);
    return {
      id: codigo + '_' + competencia,
      cabeca: { formato: FORMATO, codigo, empresa: dados.nomeDe.get(codigo) || '', competencia, geradoEm, origem },
      resumo: { ...conferir(contas, lancamentos), contasForaDoPlano: semConta },
      contas, lancamentos,
    };
  });
}

// ---------- a gravação ----------

/** A lista em textos json, cada um com até max bytes. */
function emPartes(itens, max = MAX_PARTE) {
  const partes = [];
  let atual = [], tam = 2;
  for (const item of itens) {
    const t = JSON.stringify(item), n = Buffer.byteLength(t) + 1;
    if (atual.length && tam + n > max) { partes.push('[' + atual.join(',') + ']'); atual = []; tam = 2; }
    atual.push(t);
    tam += n;
  }
  if (atual.length) partes.push('[' + atual.join(',') + ']');
  return partes;
}

function montarDoc(d) {
  const contas = emPartes(d.contas), lancamentos = emPartes(d.lancamentos);
  const versao = crypto.createHash('sha256').update(JSON.stringify([d.cabeca.empresa, contas, lancamentos])).digest('hex').slice(0, 16);
  const partes = [];
  for (const [tipo, lista] of [['contas', contas], ['lancamentos', lancamentos]]) {
    lista.forEach((json, n) => partes.push({ id: versao + '-' + tipo + '-' + String(n).padStart(3, '0'), dados: { n, versao, json } }));
  }
  return { meta: { ...d.cabeca, versao, partes: { contas: contas.length, lancamentos: lancamentos.length }, resumo: d.resumo }, partes };
}

/**
 * Grava um mês. As partes novas entram primeiro, com a versão no nome; só então o documento passa a apontar para elas (a
 * tela nunca vê metade); por último saem as velhas. Sem mudança nos números: só a data e o backup. Devolve o que fez.
 */
async function gravarDoc(db, d) {
  const ref = db.collection(COLECAO).doc(d.id);
  const { meta, partes } = montarDoc(d);
  const antes = await ref.get();
  if (antes.exists && antes.data().versao === meta.versao) {
    await ref.update({ geradoEm: meta.geradoEm, origem: meta.origem });
    return 'igual';
  }
  for (const p of partes) await ref.collection('partes').doc(p.id).set(p.dados);
  await ref.set(meta);
  const novas = new Set(partes.map(p => p.id));
  for (const velha of await ref.collection('partes').listDocuments()) if (!novas.has(velha.id)) await velha.delete();
  return 'gravado';
}

// ---------- rodar ----------

function opcoes(argv, aqui) {
  const arg = (nome, padrao = '') => { const i = argv.indexOf('--' + nome); return i >= 0 ? argv[i + 1] || '' : padrao; };
  const arquivo = arg('config', path.join(aqui, 'alterdata-noturno.json'));
  const cfg = fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, '')) : {};
  const empresas = (arg('empresas') ? arg('empresas').split(',') : cfg.empresas || EMPRESAS_PADRAO).map(Number);
  if (!empresas.length || empresas.some(c => !Number.isInteger(c) || c < 1 || c > 99999)) throw new Error('lista de empresas inválida');
  const meses = Number(arg('meses') || cfg.meses || MESES_PADRAO);
  if (!Number.isInteger(meses) || meses < 1 || meses > 36) throw new Error('quantidade de meses inválida');
  return {
    empresas: [...new Set(empresas)], meses, seco: argv.includes('--seco'),
    backup: arg('backup', cfg.backup || PASTA_PADRAO),
    pgRestore: arg('pg-restore', cfg.pgRestore || path.join(aqui, 'bin', 'pg_restore.exe')),
    robo: path.resolve(arg('robo', cfg.robo || aqui)),
    saida: arg('saida'),
  };
}

async function rodar(o, { log, db, agoraMs = Date.now() }) {
  const backup = acharBackup(o.backup, agoraMs);
  const velho = agoraMs - backup.quandoMs > VELHO_DEPOIS_MS;
  if (velho) log('ATENÇÃO: o backup mais novo é de ' + backup.dia + ' (o backup da madrugada não saiu?)');
  log('backup ' + backup.nome + '; empresas: ' + o.empresas.join(', '));
  const aberto = await abrirBackup({ pgRestore: o.pgRestore, arquivo: backup.caminho, codigos: o.empresas });
  const meses = mesesAte(backup.dia, o.meses);
  const geradoEm = new Date(agoraMs).toISOString();
  const feitas = [], falhas = [];
  for (const codigo of o.empresas) {
    try {
      let gravados = 0, iguais = 0, avisos = 0;
      const dados = await lerEmpresa(aberto, codigo, meses[0]);
      for (const d of gerarDaEmpresa(dados, codigo, meses, { geradoEm, origem: backup.nome })) {
        const r = d.resumo;
        // partida dobrada aberta é dado quebrado: não troca o que já está no ar
        if (r.diferenca !== 0) throw new Error(d.cabeca.competencia + ': débitos e créditos não fecham; não gravei');
        if (r.contasDivergentes || r.contasForaDoPlano) { avisos++; log('empresa ' + codigo + ' ' + d.cabeca.competencia + ': ' + r.contasDivergentes + ' conta(s) com razão diferente do balancete, ' + r.contasForaDoPlano + ' fora do plano'); }
        if (o.saida) {
          fs.mkdirSync(o.saida, { recursive: true });
          fs.writeFileSync(path.join(o.saida, 'balancete-' + codigo + '-' + d.cabeca.competencia + '.json'), JSON.stringify({ ...d.cabeca, contas: d.contas, lancamentos: d.lancamentos }));
        }
        if (db) { if (await gravarDoc(db, d) === 'igual') iguais++; else gravados++; }
        log('empresa ' + codigo + ' ' + d.cabeca.competencia + ': ' + r.contas + ' contas, ' + r.lancamentos + ' lançamentos');
      }
      feitas.push({ codigo, gravados, iguais, avisos });
    } catch (e) {
      log('empresa ' + codigo + ' FALHOU: ' + e.message);
      falhas.push({ codigo, erro: String(e.message).slice(0, 300) });
    }
  }
  return { ok: !falhas.length && !velho, backup: backup.nome, backupVelho: velho, meses, feitas, falhas };
}

async function principal(argv) {
  const log = (...m) => console.log(new Date().toLocaleString('pt-BR'), '[alterdata-noturno]', ...m);
  const comecou = Date.now();
  // a máquina é a de produção (o Alterdata e os robôs): esta soma vai com prioridade baixa
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* segue na normal */ }
  let db = null;
  try {
    const o = opcoes(argv, __dirname);
    const dentro = o.saida ? path.relative(path.join(o.robo, '..'), path.resolve(o.saida)) : '..';
    if (!dentro.startsWith('..') && !path.isAbsolute(dentro)) throw new Error('a saída tem dado de cliente: escolha uma pasta fora do repositório');
    if (!o.seco) db = require(path.join(o.robo, 'firestore-client')).getDb(PROJETO);
    const r = await rodar(o, { log, db });
    if (db) await db.collection('robo').doc('alterdataBalancete').set({ ...r, quando: new Date().toISOString(), maquina: os.hostname() });
    log((r.ok ? 'terminou' : 'terminou COM PROBLEMA') + ' em ' + Math.round((Date.now() - comecou) / 1000) + ' s' + (o.seco ? ' (seco: nada gravado no banco)' : ''));
    return r.ok ? 0 : 1;
  } catch (e) {
    log('FALHOU: ' + e.message);
    if (db) await db.collection('robo').doc('alterdataBalancete').set({ ok: false, erro: String(e.message).slice(0, 300), quando: new Date().toISOString(), maquina: os.hostname() }).catch(() => {});
    return 1;
  }
}

if (require.main === module) principal(process.argv.slice(2)).then(c => { process.exitCode = c; setTimeout(() => process.exit(c), 5000).unref(); });

module.exports = {
  FORMATO, COLECAO, abrirBackup, lerEmpresa, escolherBackup, selecionarDoIndice, leitorDoCopy, mesesAte, planoDaEmpresa, balanceteDoMes, razaoDoMes,
  juntarRazao, conferir, gerarDaEmpresa, emPartes, montarDoc, gravarDoc, opcoes, rodar,
};
