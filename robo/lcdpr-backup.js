// O LCDPR transmitido, tirado do backup do Alterdata (03/12/2026: "puxa do backup os lancamentos de anos anteriores";
// "verifique o lcdpr que foi transmitido e resolva os problemas de leitura errada"). Processo PRÓPRIO, rodado À MÃO no
// NILMA-SERVER quando se quer trazer o LCDPR (03/12/2026: "precisava fazer isso so uma vez"): uma vez para os anos já
// transmitidos e, depois, só se pedirem (o ano que fechou). Não é agendado, e nada do robô de produção chama este arquivo.
// O mesmo modelo do robô do balancete (robo/alterdata-noturno.js): só lê o backup, nunca o banco vivo do Alterdata.
//
// O LCDPR do Alterdata não guarda data, valor nem histórico: ele MARCA lançamentos do razão (estrutura levantada no
// backup pela sessão do servidor em 03/12/2026). Então:
//   1. pega o .bcir mais novo (o backup que o Alterdata faz toda madrugada);
//   2. o pg_restore tira dele SÓ estas tabelas, direto para a memória (nada de cliente vai para o disco):
//        wcont.livro_caixa_produtor_rural_movimento  o que entra no LCDPR: a empresa, o imóvel, o participante, o tipo
//                                                    do documento e do lançamento e o iddocumento do razão
//        wcont.livro_caixa_produtor_rural_imovel     o código do imóvel
//        wcont.livro_caixa_produtor_rural_conta      as contas do plano que entram no LCDPR (e o tipo delas)
//        wcont.contas e wcont.empcont                o código (reduzida) e o nome de cada conta, no plano da empresa
//        wcont.mv<empresa 5 dígitos>                 o razão: a data, a conta, a contrapartida, o valor, o histórico
//                                                    e o documento
//   3. junta o movimento do LCDPR com o razão (pelo iddocumento) e fica com a linha da conta do LCDPR (a despesa ou a
//      receita; a contrapartida é o Caixa ou o banco). Um documento com várias partidas do LCDPR vira um lançamento por
//      partida. O "não considerar na LCDPR" fica de fora;
//   4. grava no Firestore do Entregas um documento por empresa e ano: lcdprEmpresas/{empresa}/alterdata/{AAAA}, com os
//      lançamentos num texto JSON. Rodar de novo reescreve; sem mudança, só a data do backup muda.
//
// LGPD: o participante só fica quando é CNPJ (o CPF de quem é pessoa física não é gravado); CPF escrito no histórico sai
// mascarado; os terceiros (nome, endereço, telefone) nem são lidos. O log não leva nome, conta nem valor.
//
//   node lcdpr-backup.js [--seco] [--empresas 62] [--saida <pasta fora do repositório>]
//     --backup <pasta ou arquivo>   --pg-restore <pg_restore.exe>   --robo <pasta robo, para o banco>
//     --config <json>               { "empresas": [62] }   (o padrão: lcdpr-backup.json ao lado)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const FORMATO = 'nads-lcdpr-alterdata';
const PROJETO = 'entregas-2e5e2';
const EMPRESAS_PADRAO = [62];
const PASTA_PADRAO = 'D:\\ESPELHO BACKUP ALTERDATA\\431197\\ALTERDATA_PACK';
const NOME_DO_BACKUP = /^ALTERDATA_PACK\[(\d{4})\.(\d\d)\.(\d\d)\.(\d\d)\.(\d\d)\.(\d\d)\]\.postgres\.bcir$/i;
const PARADO_HA_MS = 10 * 60 * 1000;     // o arquivo mexido há menos que isso ainda pode estar sendo copiado
const VELHO_DEPOIS_MS = 36 * 36e5;       // backup mais velho que isso: grava, mas avisa
const MAX_DOC = 900 * 1000;              // bytes do JSON de um ano (o documento do Firestore vai até 1 MiB)

const T = {
  movimento: 'wcont.livro_caixa_produtor_rural_movimento',
  imovel: 'wcont.livro_caixa_produtor_rural_imovel',
  conta: 'wcont.livro_caixa_produtor_rural_conta',
  contas: 'wcont.contas',
  empcont: 'wcont.empcont',
};
const cinco = codigo => String(codigo).padStart(5, '0');
const razaoDe = codigo => 'wcont.mv' + cinco(codigo);

// ---------- o backup (o mesmo jeito do alterdata-noturno.js) ----------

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

/** As linhas do índice do backup (pg_restore -l) com os dados das tabelas que interessam, e as que faltaram. */
function selecionarDoIndice(indice, codigos) {
  const querem = new Set(Object.values(T));
  for (const c of codigos) querem.add(razaoDe(c));
  const linhas = [], achadas = new Set();
  for (const l of String(indice).split(/\r?\n/)) {
    const m = /^\d+; \d+ \d+ TABLE DATA (\S+) (\S+) /.exec(l);
    if (m && querem.has(m[1] + '.' + m[2])) { linhas.push(l); achadas.add(m[1] + '.' + m[2]); }
  }
  return { linhas, faltam: [...querem].filter(t => !achadas.has(t)) };
}

const ESCAPES = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };
function campo(v) {
  if (v === '\\N' || v === undefined) return null;
  return v.indexOf('\\') < 0 ? v : v.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)/g, (_, e) =>
    ESCAPES[e] || (/^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8)) : e.length > 1 ? String.fromCharCode(parseInt(e.slice(1), 16)) : e));
}

/**
 * Lê a saída do pg_restore linha a linha. querem: { 'wcont.contas': { colunas: [...], linha: obj => {} } }. Só as colunas
 * pedidas são lidas. A tabela sem uma coluna pedida para tudo (o Alterdata mudou a estrutura: melhor parar que ler errado).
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
      // as colunas também podem ser escolhidas pelo que a tabela tem (28/12/2026, dp-funcionarios.js)
      const indices = (typeof destino.colunas === 'function' ? destino.colunas(colunas) : destino.colunas).map(c => {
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
  const lista = path.join(os.tmpdir(), 'lcdpr-backup-' + process.pid + '.list');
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

// ---------- o LCDPR ----------

const verdade = v => v === true || v === 't' || v === 'true' || v === '1';
const numero = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const centavos = n => Math.round(n * 100) / 100 || 0;
const { limparDocumento } = require('./gerado/documento');
/** o CPF escrito no texto sai mascarado (o histórico às vezes traz o de quem recebeu) */
const semCpf = t => String(t || '').replace(/(?<![\d./-])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?![\d/])/g, '***.***.***-**');
const umaLinha = t => String(t || '').replace(/\s+/g, ' ').trim();

/**
 * Os lançamentos do LCDPR de uma empresa, a partir do que foi lido do backup (tudo puro, para testar sem backup):
 *   movimentos  [{ livro_caixa_produtor_rural_id, livro_caixa_produtor_rural_imovel_id, cpf_cnpj, tipo_documento,
 *                 iddocumento_lancamento_contabil, tipo_lancamento, nao_considerar_lcto_na_lcdpr }]
 *   razao       [{ iddocumento, dtlancamento, idconta, idcontrapartida, vllancamento, dshistorico, dsdocumento }]
 *   contas      Map idconta → { codigo, nome }   (o plano da empresa)
 *   imoveis     Map id → código do imóvel
 *   doLcdpr     Map idconta → tipo_lancamento    (as contas que entram no LCDPR)
 * Devolve { lancamentos, semRazao, foraDoLcdpr, ignorados }: os lançamentos (do mais antigo ao mais novo) e quantos
 * movimentos ficaram de fora porque o documento não está no razão, porque nenhuma partida é de conta do LCDPR ou porque
 * estão marcados "não considerar".
 */
function lancamentosDoLcdpr(codigo, { movimentos, razao, contas, imoveis, doLcdpr }) {
  const porDocumento = new Map();
  for (const r of razao) {
    const k = String(r.iddocumento);
    const lista = porDocumento.get(k);
    if (lista) lista.push(r); else porDocumento.set(k, [r]);
  }
  const conta = id => contas.get(String(id)) || { codigo: id == null ? '' : String(id), nome: '' };
  const lancamentos = [];
  let semRazao = 0, foraDoLcdpr = 0, ignorados = 0;
  const vistos = new Set();
  for (const m of movimentos) {
    if (numero(m.livro_caixa_produtor_rural_id) !== codigo) continue;
    if (verdade(m.nao_considerar_lcto_na_lcdpr)) { ignorados++; continue; }
    const doc = String(m.iddocumento_lancamento_contabil);
    if (vistos.has(doc)) continue; // o mesmo documento marcado duas vezes: uma só
    vistos.add(doc);
    const partidas = porDocumento.get(doc);
    if (!partidas) { semRazao++; continue; }
    const doLivro = partidas.filter(p => doLcdpr.has(String(p.idconta)));
    if (!doLivro.length) { foraDoLcdpr++; continue; }
    const participante = limparDocumento(m.cpf_cnpj || '');
    for (const p of doLivro) {
      const c = conta(p.idconta), cp = conta(p.idcontrapartida);
      lancamentos.push({
        data: String(p.dtlancamento || '').slice(0, 10),
        conta: c.codigo, contaNome: c.nome,
        contrapartida: cp.codigo, contrapartidaNome: cp.nome,
        valor: centavos(Math.abs(numero(p.vllancamento))),
        historico: semCpf(umaLinha(p.dshistorico)).slice(0, 400),
        documento: umaLinha(p.dsdocumento).slice(0, 60),
        imovel: String(imoveis.get(String(m.livro_caixa_produtor_rural_imovel_id)) ?? ''),
        tipoLanc: String(m.tipo_lancamento ?? doLcdpr.get(String(p.idconta)) ?? ''),
        tipoDoc: String(m.tipo_documento ?? ''),
        // só o CNPJ: o CPF de pessoa física não é gravado
        cnpj: participante.length === 14 ? participante : '',
      });
    }
  }
  lancamentos.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  return { lancamentos, semRazao, foraDoLcdpr, ignorados };
}

/** Os lançamentos separados por ano (AAAA), na ordem. */
function porAno(lancamentos) {
  const anos = new Map();
  for (const l of lancamentos) {
    const ano = l.data.slice(0, 4);
    if (!/^\d{4}$/.test(ano)) continue;
    if (!anos.has(ano)) anos.set(ano, []);
    anos.get(ano).push(l);
  }
  return anos;
}

/** O documento de um ano: o JSON dos lançamentos e a versão (o hash deles), para não regravar o que não mudou. */
function montarAno(codigo, ano, lancamentos, { geradoEm, origem }) {
  const json = JSON.stringify(lancamentos);
  if (Buffer.byteLength(json) > MAX_DOC) throw new Error(ano + ': lançamentos demais para um documento (' + Math.round(Buffer.byteLength(json) / 1024) + ' KB)');
  const versao = crypto.createHash('sha256').update(json).digest('hex').slice(0, 16);
  const total = centavos(lancamentos.reduce((t, l) => t + l.valor, 0));
  return { id: ano, dados: { formato: FORMATO, empresa: codigo, ano, origem, geradoEm, versao, quantos: lancamentos.length, total, json } };
}

/** Grava um ano. Sem mudança nos lançamentos: só a data e o backup. Devolve o que fez. */
async function gravarAno(db, codigo, doc) {
  const ref = db.collection('lcdprEmpresas').doc(String(codigo)).collection('alterdata').doc(doc.id);
  const antes = await ref.get();
  if (antes.exists && antes.data().versao === doc.dados.versao) {
    await ref.update({ geradoEm: doc.dados.geradoEm, origem: doc.dados.origem });
    return 'igual';
  }
  await ref.set(doc.dados);
  return 'gravado';
}

// ---------- ler o backup ----------

/** O que é de todas as empresas: as contas do LCDPR, os imóveis, o plano de cada empresa e as contas. */
async function abrirBackup({ pgRestore, arquivo, codigos }) {
  const indice = execFileSync(pgRestore, ['-l', arquivo], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  const sel = selecionarDoIndice(indice, []);
  if (sel.faltam.length) throw new Error('o backup não tem ' + sel.faltam.join(', '));
  const comuns = { planoDe: new Map(), contasDoPlano: [], imoveis: new Map(), doLcdpr: new Map(), movimentos: [] };
  const querem = new Set(codigos.map(Number));
  await extrair({ pgRestore, arquivo, itens: sel.linhas, querem: {
    [T.empcont]: { colunas: ['idempresa', 'idplanodecontas'], linha: o => comuns.planoDe.set(Number(o.idempresa), String(o.idplanodecontas)) },
    [T.contas]: { colunas: ['idconta', 'idplanodecontas', 'cdchamada', 'nmconta'], linha: o => comuns.contasDoPlano.push(o) },
    [T.imovel]: { colunas: ['id', 'codigo'], linha: o => comuns.imoveis.set(String(o.id), String(o.codigo ?? '')) },
    [T.conta]: { colunas: ['contas_idconta', 'tipo_lancamento'], linha: o => comuns.doLcdpr.set(String(o.contas_idconta), String(o.tipo_lancamento ?? '')) },
    [T.movimento]: {
      colunas: ['livro_caixa_produtor_rural_id', 'livro_caixa_produtor_rural_imovel_id', 'cpf_cnpj', 'tipo_documento', 'iddocumento_lancamento_contabil', 'tipo_lancamento', 'nao_considerar_lcto_na_lcdpr'],
      linha: o => { if (querem.has(numero(o.livro_caixa_produtor_rural_id))) comuns.movimentos.push(o); },
    },
  } });
  return { pgRestore, arquivo, indice, comuns };
}

/** O razão de uma empresa (só os documentos marcados no LCDPR) e o plano dela. */
async function lerEmpresa(backup, codigo) {
  const { comuns } = backup;
  const plano = comuns.planoDe.get(codigo);
  const contas = new Map(comuns.contasDoPlano.filter(c => String(c.idplanodecontas) === plano).map(c => [String(c.idconta), { codigo: String(c.cdchamada ?? c.idconta), nome: umaLinha(c.nmconta) }]));
  const movimentos = comuns.movimentos.filter(m => numero(m.livro_caixa_produtor_rural_id) === codigo);
  const docs = new Set(movimentos.map(m => String(m.iddocumento_lancamento_contabil)));
  const sel = selecionarDoIndice(backup.indice, [codigo]);
  if (sel.faltam.includes(razaoDe(codigo))) throw new Error('o backup não tem o razão da empresa (' + razaoDe(codigo) + ')');
  const itens = sel.linhas.filter(l => l.includes(' wcont mv' + cinco(codigo) + ' '));
  const razao = [];
  await extrair({ pgRestore: backup.pgRestore, arquivo: backup.arquivo, itens, querem: {
    [razaoDe(codigo)]: {
      colunas: ['iddocumento', 'dtlancamento', 'idconta', 'idcontrapartida', 'vllancamento', 'dshistorico', 'dsdocumento'],
      linha: o => { if (docs.has(String(o.iddocumento))) razao.push(o); },
    },
  } });
  return { movimentos, razao, contas, imoveis: comuns.imoveis, doLcdpr: comuns.doLcdpr };
}

// ---------- rodar ----------

function opcoes(argv, aqui) {
  const arg = (nome, padrao = '') => { const i = argv.indexOf('--' + nome); return i >= 0 ? argv[i + 1] || '' : padrao; };
  const arquivo = arg('config', path.join(aqui, 'lcdpr-backup.json'));
  const cfg = fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, '')) : {};
  const empresas = (arg('empresas') ? arg('empresas').split(',') : cfg.empresas || EMPRESAS_PADRAO).map(Number);
  if (!empresas.length || empresas.some(c => !Number.isInteger(c) || c < 1 || c > 99999)) throw new Error('lista de empresas inválida');
  return {
    empresas: [...new Set(empresas)], seco: argv.includes('--seco'),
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
  const geradoEm = new Date(agoraMs).toISOString();
  const feitas = [], falhas = [];
  for (const codigo of o.empresas) {
    try {
      const r = lancamentosDoLcdpr(codigo, await lerEmpresa(aberto, codigo));
      let gravados = 0, iguais = 0;
      const anos = [];
      for (const [ano, lancs] of porAno(r.lancamentos)) {
        const doc = montarAno(codigo, ano, lancs, { geradoEm, origem: backup.nome });
        if (o.saida) {
          fs.mkdirSync(o.saida, { recursive: true });
          fs.writeFileSync(path.join(o.saida, 'lcdpr-' + codigo + '-' + ano + '.json'), JSON.stringify({ ...doc.dados, json: undefined, lancamentos: lancs }));
        }
        if (db) { if (await gravarAno(db, codigo, doc) === 'igual') iguais++; else gravados++; }
        anos.push({ ano, quantos: lancs.length });
      }
      log('empresa ' + codigo + ': ' + r.lancamentos.length + ' lançamentos em ' + anos.length + ' ano(s); fora: ' + r.semRazao + ' sem o razão, ' + r.foraDoLcdpr + ' sem conta do LCDPR, ' + r.ignorados + ' "não considerar"');
      feitas.push({ codigo, anos, gravados, iguais, semRazao: r.semRazao, foraDoLcdpr: r.foraDoLcdpr, ignorados: r.ignorados });
    } catch (e) {
      log('empresa ' + codigo + ' FALHOU: ' + e.message);
      falhas.push({ codigo, erro: String(e.message).slice(0, 300) });
    }
  }
  return { ok: !falhas.length && !velho, backup: backup.nome, backupVelho: velho, feitas, falhas };
}

async function principal(argv) {
  const log = (...m) => console.log(new Date().toLocaleString('pt-BR'), '[lcdpr-backup]', ...m);
  const comecou = Date.now();
  // a máquina é a de produção (o Alterdata e os robôs): esta leitura vai com prioridade baixa
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* segue na normal */ }
  let db = null;
  try {
    const o = opcoes(argv, __dirname);
    const dentro = o.saida ? path.relative(path.join(o.robo, '..'), path.resolve(o.saida)) : '..';
    if (!dentro.startsWith('..') && !path.isAbsolute(dentro)) throw new Error('a saída tem dado de cliente: escolha uma pasta fora do repositório');
    if (!o.seco) db = require(path.join(o.robo, 'firestore-client')).getDb(PROJETO);
    const r = await rodar(o, { log, db });
    if (db) await db.collection('robo').doc('lcdprBackup').set({ ...r, quando: new Date().toISOString(), maquina: os.hostname() });
    log((r.ok ? 'terminou' : 'terminou COM PROBLEMA') + ' em ' + Math.round((Date.now() - comecou) / 1000) + ' s' + (o.seco ? ' (seco: nada gravado no banco)' : ''));
    return r.ok ? 0 : 1;
  } catch (e) {
    log('FALHOU: ' + e.message);
    if (db) await db.collection('robo').doc('lcdprBackup').set({ ok: false, erro: String(e.message).slice(0, 300), quando: new Date().toISOString(), maquina: os.hostname() }).catch(() => {});
    return 1;
  }
}

if (require.main === module) principal(process.argv.slice(2)).then(c => { process.exitCode = c; setTimeout(() => process.exit(c), 5000).unref(); });

module.exports = {
  FORMATO, PASTA_PADRAO, PROJETO, T, acharBackup, extrair, escolherBackup, selecionarDoIndice, leitorDoCopy, lancamentosDoLcdpr, porAno, montarAno, gravarAno, abrirBackup, lerEmpresa, opcoes, rodar, semCpf,
};
