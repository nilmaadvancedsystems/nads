// A virada do ano no mapa do Drive (30/12/2026): o ano atual e o anterior ao vivo, cada um no seu documento, sem dezembro sumir
// de lugar nenhum. Banco, Drive e relógio de mentira, dados inventados. Rode com: node robo/teste-virada-do-ano.js
const Module = require('module');
const carregar = Module._load;
class FieldValue { constructor(op, v) { this.op = op; this.v = v; } static delete() { return new FieldValue('tirar'); } static arrayUnion(...v) { return new FieldValue('mais', v); } static arrayRemove(...v) { return new FieldValue('menos', v); } }
Module._load = function (pedido, pai, ...resto) {
  if (pedido === 'firebase-admin/firestore') return { FieldValue };
  if (/gmail-client$|\/painel$/.test(pedido)) return { getAuth: () => null, atividade() {} };
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const DataReal = Date;
let relogio = 0;
global.Date = class extends DataReal { constructor(...a) { if (a.length) super(...a); else super(relogio); } static now() { return relogio; } };
const em = iso => { relogio = DataReal.parse(iso); };

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}

// ---------- o Drive: { id: { name, pai, pasta } } ----------
const PASTA = 'application/vnd.google-apps.folder';
let arq = {}, mudancas = [], listas = 0;
const mudou = id => mudancas.push(id);
/** põe um arquivo pelo caminho a partir do Meu Drive (cria as pastas); o id é o próprio caminho */
function por(caminho) {
  const partes = caminho.split('/');
  partes.forEach((name, k) => {
    const id = partes.slice(0, k + 1).join('/');
    if (!arq[id]) { arq[id] = { id, name, parents: [k ? partes.slice(0, k).join('/') : 'root'], mimeType: k === partes.length - 1 && /\./.test(name) ? 'application/pdf' : PASTA, size: '9' }; mudou(id); }
  });
}
function tirar(caminho) { delete arq[caminho]; mudou(caminho); }
const drive = {
  changes: {
    getStartPageToken: async () => ({ data: { startPageToken: String(mudancas.length) } }),
    list: async ({ pageToken }) => ({ data: { newStartPageToken: String(mudancas.length), changes: mudancas.slice(Number(pageToken)).map(id => (arq[id] ? { fileId: id, file: arq[id] } : { fileId: id, removed: true })) } }),
  },
  files: {
    get: async ({ fileId }) => { if (!arq[fileId]) throw new Error('404'); return { data: Object.assign({ md5Checksum: 'm' + fileId }, arq[fileId], { size: '99999999' }) }; },
    list: async ({ q }) => {
      listas++;
      const pais = new Set([...q.matchAll(/'([^']+)' in parents/g)].map(m => m[1])), nome = (/name = '([^']+)'/.exec(q) || [])[1];
      return { data: { files: Object.values(arq).filter(f => pais.has(f.parents[0]) && (!nome || f.name === nome)) } };
    },
  },
};

// ---------- o banco ----------
let docs = {}, leituras = [], gravacoes = [];
const junta = (a, b) => { const r = Object.assign({}, a); for (const [k, v] of Object.entries(b)) { if (v instanceof FieldValue) { if (v.op === 'tirar') delete r[k]; else r[k] = v.op === 'mais' ? [...new Set((r[k] || []).concat(v.v))] : (r[k] || []).filter(x => !v.v.includes(x)); } else r[k] = v && typeof v === 'object' && !Array.isArray(v) ? junta(r[k] || {}, v) : v; } return r; };
const foto = c => ({ id: c.split('/').pop(), exists: !!docs[c], data: () => docs[c] });
const ref = c => ({
  id: c.split('/').pop(), get: async () => { leituras.push(c); return foto(c); },
  set: async (d, o) => { gravacoes.push(c); docs[c] = junta(o && o.merge ? docs[c] || {} : {}, d); },
  update: async d => { gravacoes.push(c); docs[c] = junta(docs[c] || {}, d); },
  delete: async () => { delete docs[c]; }, collection: s => colecao(c + '/' + s),
});
const colecao = (c, filtros = []) => ({
  doc: id => ref(c + '/' + id), limit: () => colecao(c, filtros), where: (campo, op, v) => colecao(c, filtros.concat(x => (op === 'in' ? v.includes(x[campo]) : x[campo] === v))),
  get: async () => {
    const l = Object.keys(docs).filter(k => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/') && filtros.every(f => f(docs[k]))).map(foto);
    leituras.push(...(l.length ? l.map(x => c + '/' + x.id) : [c]));
    return { docs: l, empty: !l.length, size: l.length, forEach: f => l.forEach(f) };
  },
});
const db = { collection: colecao };

const di = require('./drive-indice');
const dp = require('./envios-do-dp');
const gf = require('./guias-do-fiscal');
di.usarDriveDeTeste(drive);
const log = (...m) => { if (/erro|não foi/.test(m.join(' '))) console.log('  log:', ...m); };
const raiz = ano => docs['driveIndice/raiz' + (ano ? '-' + ano : '')];
const lista = (col, comp, cod = '9001') => (((docs[col + '/' + comp] || {}).clientes || {})[cod] || { arquivos: [] }).arquivos.map(a => a.i);
const novoEstado = () => ({ dono: new Map(), pais: new Map() });

const A26 = '2026/9001 - PADARIA INVENTADA', A27 = '2027/9001 - PADARIA INVENTADA';
const FOLHA_12 = A26 + '/DEPARTAMENTO PESSOAL/12/Folha 12-2026.pdf', DAS_12 = A26 + '/FISCAL/SIMPLES NACIONAL/01. DAS/12/12-2026.pdf';
const RESCISAO_01 = A27 + '/DEPARTAMENTO PESSOAL/01/Rescisao.pdf', DAS_01 = A27 + '/FISCAL/SIMPLES NACIONAL/01. DAS/01/01-2027.pdf';
const EXTRATO_01 = A27 + '/CONTÁBIL/EXTRATOS/2027/01/BANCÁRIOS/SICOOB/01-2027.pdf', TARDE_12 = A27 + '/SOCIETÁRIO/FOLHA DE PAGAMENTO/2026/12/Folha complementar.pdf';

(async () => {
  // ---------- 31/12/2026, 22h em Brasília (no servidor já é dia 1º) ----------
  em('2027-01-01T01:00:00Z');
  igual('31/12 às 22h: ainda é dezembro', di.hojeEmBrasilia(), { ano: '2026', mes: 12 });
  docs['config/indiceDrive'] = { marcar: true, contas: false };
  docs['clientes/k1'] = { ativo: true, codigoOrigem: '9001', nome: 'PADARIA INVENTADA' };
  docs['clientes/k2'] = { ativo: true, codigoOrigem: '9002', nome: 'OFICINA INVENTADA' };
  por('2025/9001 - PADARIA INVENTADA/velho.pdf'); por(FOLHA_12); por(DAS_12); por('2026/9002 - OFICINA INVENTADA/ficha.pdf');
  const e = novoEstado();
  await di.varreduraCompleta(db, log, e);
  igual('dezembro: só 2026 é lido, 2025 fica no seletor', [raiz().pastaNome, raiz().clientes.length, raiz().anos.map(a => a.nome), raiz('2025')], ['2026', 2, ['2025'], undefined]);
  igual('dezembro: a folha e a guia de 12/2026 na lista', [lista('dpArquivos', '2026-12'), lista('fiscalArquivos', '2026-12')], [[FOLHA_12], [DAS_12]]);
  await di.conferirMudancas(db, e, log);
  leituras = []; listas = 0; mudou(FOLHA_12);
  await di.conferirMudancas(db, e, log);
  igual('dezembro: uma mudança não lê documento de outro ano', leituras.filter(x => /raiz-/.test(x)), []);

  // ---------- 01/01/2027, sem a pasta 2027 ----------
  em('2027-01-01T12:00:00Z');
  leituras = []; listas = 0;
  await di.conferirMudancas(db, e, log);
  await di.conferirMudancas(db, e, log);
  igual('01/01 sem a pasta 2027: segue com 2026 e procura uma vez, não a cada minuto', [raiz().pastaNome, listas, leituras.filter(x => /raiz-2027/.test(x)).length], ['2026', 1, 1]);
  await di.varreduraCompleta(db, log, e);
  igual('01/01, a releitura da madrugada sem a pasta 2027: nada some', [raiz().pastaNome, raiz().clientes.length, raiz('2027'), lista('dpArquivos', '2026-12'), lista('fiscalArquivos', '2026-12')], ['2026', 2, undefined, [FOLHA_12], [DAS_12]]);

  // ---------- 05/01/2027, a pasta 2027 nasce com o robô ligado ----------
  em('2027-01-05T12:00:00Z');
  por(RESCISAO_01); por(DAS_01); por(EXTRATO_01); por(TARDE_12);
  await di.conferirMudancas(db, e, log);
  igual('05/01: a raiz continua cheia em 2026 e 2027 ganha o mapa dela', [raiz().pastaNome, raiz().clientes.length, raiz('2027').pastaNome, raiz('2027').clientes.map(c => c.codigo)], ['2026', 2, '2027', ['9001']]);
  igual('05/01: 2027 entra no seletor (e nas pastas que o robô abre)', raiz().anos.map(a => a.nome), ['2027', '2025']);
  igual('05/01: janeiro aparece no DP e nas guias', [lista('dpArquivos', '2027-01'), lista('fiscalArquivos', '2027-01')], [[RESCISAO_01], [DAS_01]]);
  igual('05/01: dezembro junta as duas pastas', [lista('dpArquivos', '2026-12').sort(), lista('fiscalArquivos', '2026-12')], [[FOLHA_12, TARDE_12].sort(), [DAS_12]]);
  igual('05/01: o extrato de 01/2027 marca a Pendências e vai para a fila', [docs['documentosMensal/k1_2027-01'].extrato, docs['extratosRecebidos/drive_' + EXTRATO_01].competencia], [true, '2027-01']);
  igual('quem lê escolhe pelo ano', [(await di.raizDoAno(db, '2026')).pastaNome, (await di.raizDoAno(db, '2027')).pastaNome, await di.raizDoAno(db, '2024')], ['2026', '2027', null]);

  // a mudança numa pasta não apaga o que é da outra, nas duas ordens
  const DEZ2 = A26 + '/DEPARTAMENTO PESSOAL/12/FGTS 12-2026.pdf', JAN2 = A27 + '/DEPARTAMENTO PESSOAL/01/Adiantamento.pdf';
  gravacoes = []; por(DEZ2);
  await di.conferirMudancas(db, e, log);
  igual('mudou 2026: dezembro junto e janeiro intacto', [lista('dpArquivos', '2026-12').sort(), lista('dpArquivos', '2027-01')], [[DEZ2, FOLHA_12, TARDE_12].sort(), [RESCISAO_01]]);
  igual('mudou 2026: o mapa de 2027 não é regravado', gravacoes.includes('driveIndice/raiz-2027'), false);
  gravacoes = []; leituras = []; por(JAN2);
  await di.conferirMudancas(db, e, log);
  igual('mudou 2027: dezembro intacto e janeiro novo', [lista('dpArquivos', '2026-12').sort(), lista('dpArquivos', '2027-01').sort()], [[DEZ2, FOLHA_12, TARDE_12].sort(), [JAN2, RESCISAO_01].sort()]);
  igual('mudou 2027: a raiz (que as telas escutam) não é regravada', gravacoes.includes('driveIndice/raiz'), false);
  leituras = []; mudou(JAN2);
  await di.conferirMudancas(db, e, log);
  igual('a pasta do outro ano vem da memória na segunda vez', leituras.filter(x => x.startsWith('driveIndice/' + A26)), []);
  tirar(FOLHA_12); tirar(DEZ2);
  await di.conferirMudancas(db, e, log);
  igual('o arquivo que saiu do Drive sai da lista', lista('dpArquivos', '2026-12'), [TARDE_12]);
  por(FOLHA_12);

  // o robô que reinicia: tudo do banco, sem perder dezembro
  const e2 = novoEstado(); leituras = []; listas = 0;
  mudou(JAN2);
  await di.conferirMudancas(db, e2, log);
  igual('reiniciou: as duas pastas continuam na lista', [lista('dpArquivos', '2026-12').sort(), lista('dpArquivos', '2027-01').length], [[FOLHA_12, TARDE_12].sort(), 2]);

  // a madrugada relê os dois anos, com uma gravação por lista
  await di.varreduraCompleta(db, log, e2);
  igual('a madrugada de janeiro: os dois mapas e as duas listas', [raiz().pastaNome, raiz().clientes.length, raiz('2027').clientes.length, lista('dpArquivos', '2026-12').sort(), lista('dpArquivos', '2027-01').length, lista('fiscalArquivos', '2026-12')], ['2026', 2, 1, [FOLHA_12, TARDE_12].sort(), 2, [DAS_12]]);

  // o pedido da tela (o ⟳) numa pasta de 2027 faz a releitura inteira dela, e o de 2026 não apaga janeiro
  await di.conferirMudancas(db, e2, log);
  arq[A27 + '/DEPARTAMENTO PESSOAL/01/Ferias.pdf'] = { id: A27 + '/DEPARTAMENTO PESSOAL/01/Ferias.pdf', name: 'Ferias.pdf', parents: [A27 + '/DEPARTAMENTO PESSOAL/01'], mimeType: 'application/pdf', size: '9' };
  igual('⟳ na pasta de 2027', [(await di.atenderPedidoDoMapa(db, log, e2, { pastaId: A27 })).pastas, lista('dpArquivos', '2027-01').length], [1, 3]);
  await di.atenderPedidoDoMapa(db, log, e2, { pastaId: A26 });
  igual('⟳ na pasta de 2026: janeiro continua', lista('dpArquivos', '2027-01').length, 3);
  igual('⟳ no ano 2027 inteiro', [await di.atenderPedidoDoMapa(db, log, e2, { pastaId: '2027' }), lista('dpArquivos', '2026-12').length], [{ pastas: 1, arquivos: 6 }, 2]);

  // ⟳ sem a lista dos anos na memória (30/12/2026): o robô recém-ligado e logo depois da releitura completa
  const dezembro = () => lista('dpArquivos', '2026-12').sort(), AMBAS = [FOLHA_12, TARDE_12].sort();
  await di.atenderPedidoDoMapa(db, log, novoEstado(), { pastaId: A26 });
  igual('robô recém-ligado, ⟳ em 2026: dezembro com as duas pastas', dezembro(), AMBAS);
  await di.varreduraCompleta(db, log, e2);
  await di.atenderPedidoDoMapa(db, log, e2, { pastaId: A26 });
  igual('logo depois da releitura completa, ⟳ em 2026: dezembro com as duas pastas', dezembro(), AMBAS);
  const pedidoFrio = async (pastaId, nome) => {
    const i = A27 + '/DEPARTAMENTO PESSOAL/01/' + nome;
    arq[i] = { id: i, name: nome, parents: [A27 + '/DEPARTAMENTO PESSOAL/01'], mimeType: 'application/pdf', size: '9' };
    await di.atenderPedidoDoMapa(db, log, novoEstado(), { pastaId });
    const entrou = lista('dpArquivos', '2027-01').includes(i);
    delete arq[i];
    return [entrou, !!raiz('2027').varreduraEm, dezembro()];
  };
  igual('robô recém-ligado, ⟳ na pasta de 2027: o DP atualiza na hora', await pedidoFrio(A27, 'Frio1.pdf'), [true, true, AMBAS]);
  igual('robô recém-ligado, ⟳ no ano 2027 inteiro: o DP atualiza na hora', await pedidoFrio('2027', 'Frio2.pdf'), [true, true, AMBAS]);
  await di.varreduraCompleta(db, log, e2);

  // o arquivo que o robô já tinha visto muda de pasta (30/12/2026)
  const TROCADO = A26 + '/DEPARTAMENTO PESSOAL/12/Rescisao trocada.pdf';
  por(TROCADO);
  await di.conferirMudancas(db, e2, log);
  await di.conferirMudancas(db, e2, log);
  igual('no lugar errado: em dezembro', [lista('dpArquivos', '2026-12').includes(TROCADO), lista('dpArquivos', '2027-01').includes(TROCADO)], [true, false]);
  arq[TROCADO].parents = [A27 + '/DEPARTAMENTO PESSOAL/01']; mudou(TROCADO);
  await di.conferirMudancas(db, e2, log);
  igual('arrastado para 2027: sai de dezembro e entra em janeiro no mesmo minuto', [lista('dpArquivos', '2026-12').includes(TROCADO), lista('dpArquivos', '2027-01').includes(TROCADO)], [false, true]);
  // arrastado de volta e, antes da conferência de mudanças, o ⟳ na pasta de destino: a de origem também é relida
  arq[TROCADO].parents = [A26 + '/DEPARTAMENTO PESSOAL/12']; mudou(TROCADO);
  await di.atenderPedidoDoMapa(db, log, e2, { pastaId: A26 });
  await di.conferirMudancas(db, e2, log);
  igual('arrastado e ⟳ no destino: sai da lista de origem', [lista('dpArquivos', '2026-12').includes(TROCADO), lista('dpArquivos', '2027-01').includes(TROCADO)], [true, false]);
  arq[TROCADO].parents = [A27 + '/DEPARTAMENTO PESSOAL/01']; mudou(TROCADO);
  await di.conferirMudancas(db, e2, log);
  // a pasta e o arquivo dela mudam juntos, o arquivo primeiro e a pasta em outra página da resposta
  const PST = A26 + '/DEPARTAMENTO PESSOAL/12/Avulsos';
  por(PST + '/Aviso.pdf');
  await di.conferirMudancas(db, e2, log);
  await di.conferirMudancas(db, e2, log);
  arq[PST].parents = [A27 + '/DEPARTAMENTO PESSOAL/01'];
  const umaPagina = drive.changes.list;
  drive.changes.list = async ({ pageToken }) => ({ data: pageToken === 'p2'
    ? { newStartPageToken: String(mudancas.length), changes: [{ fileId: PST, file: arq[PST] }] }
    : { nextPageToken: 'p2', changes: [{ fileId: PST + '/Aviso.pdf', file: arq[PST + '/Aviso.pdf'] }] } });
  await di.conferirMudancas(db, e2, log);
  drive.changes.list = umaPagina;
  igual('a pasta arrastada para 2027, em outra página: sai de 2026 e entra em 2027', [raiz().clientes, raiz('2027').clientes].map(l => l.find(c => c.codigo === '9001').arquivos), [2, 8]);
  [TROCADO, PST + '/Aviso.pdf', PST].forEach(tirar);
  await di.conferirMudancas(db, e2, log);

  // ---------- abril ----------
  em('2027-04-02T07:00:00Z');
  await di.varreduraCompleta(db, log, e2);
  igual('abril, com metade das empresas em 2027: a raiz passa para 2027 e 2026 fica em raiz-2026', [raiz().pastaNome, raiz().clientes.length, raiz('2026').pastaNome, raiz('2026').clientes.length, raiz().anos.map(a => a.nome)], ['2027', 1, '2026', 2, ['2026', '2025']]);
  igual('abril: dezembro continua nas listas', [lista('dpArquivos', '2026-12').length, lista('fiscalArquivos', '2026-12')], [2, [DAS_12]]);
  leituras = [];
  await di.varreduraCompleta(db, log, e2);
  igual('abril, noite seguinte: 2026 não é relido inteiro', leituras.includes('driveIndice/2026/9002 - OFICINA INVENTADA'), false);
  igual('abril: a folha de 12/2026 que está nas duas pastas não é trocada pela metade', lista('dpArquivos', '2026-12').length, 2);
  await di.atenderPedidoDoMapa(db, log, e2, { pastaId: A27 });
  igual('abril, logo depois da releitura completa, ⟳ em 2027: a folha que está em 2026 continua', dezembro(), AMBAS);
  await di.conferirMudancas(db, e2, log);
  por(A26 + '/DEPARTAMENTO PESSOAL/12/Tardio.pdf');
  await di.conferirMudancas(db, e2, log);
  igual('abril: 2026 ainda é acompanhado nas mudanças', [lista('dpArquivos', '2026-12').length, raiz('2026').clientes.find(c => c.codigo === '9001').arquivos], [3, 3]);

  // com poucas empresas em 2027, a raiz espera
  igual('abril com a pasta nova quase vazia: a raiz fica no ano anterior', di.anoParaARaiz('2026', { ano: '2027', mes: 4 }, () => true, false), '2026');
  igual('já trocou: não volta', di.anoParaARaiz('2027', { ano: '2027', mes: 4 }, () => true, false), '2027');
  igual('sem a pasta do ano novo: a anterior', di.anoParaARaiz('2026', { ano: '2027', mes: 6 }, a => a === '2026', true), '2026');

  // "não se aplica": sem ter lido a pasta do ano, a falta do extrato não prova nada
  for (const m of ['01', '02', '03']) docs['documentosMensal/k2_2027-' + m] = { clienteId: 'k2', competencia: '2027-' + m, comprovante: true };
  await di.ajustarCadastroPeloIndice(db, { id: 'k2', nome: 'OFICINA INVENTADA' }, new Map(), log, false);
  igual('sem a pasta do ano: o cadastro não muda', docs['clientes/k2'].documentosNaoAplicaveis, undefined);

  // ---------- a pasta que falha (cota do Google) não some do mapa nem leva as listas ----------
  // (outra empresa: as listas por mês ficam na memória dos módulos)
  docs = { 'config/indiceDrive': { marcar: true, contas: false }, 'clientes/k3': { ativo: true, codigoOrigem: '9003', nome: 'BAZAR INVENTADO' } }; arq = {}; mudancas = [];
  const [B26, B27, FOLHA, DAS, FGTS, RESC, DAS_JAN, ADIANT] = [A26, A27, FOLHA_12, DAS_12, DEZ2, RESCISAO_01, DAS_01, JAN2].map(c => c.replace('9001 - PADARIA', '9003 - BAZAR'));
  const listar = drive.files.list;
  let tentadas = 0;
  const falhar = pasta => { drive.files.list = async a => { if (a.q.includes("'" + pasta)) { tentadas++; throw new Error('cota de mentira'); } return listar(a); }; };
  const bom = () => { drive.files.list = listar; };
  const calado = () => {};
  const resumoDe = ano => (raiz(ano) || raiz()).clientes.map(c => [c.codigo, c.arquivos]);
  em('2026-12-30T12:00:00Z');
  por(FOLHA); por(DAS); por('2026/9002 - OFICINA INVENTADA/ficha.pdf');
  const f = novoEstado();
  await di.varreduraCompleta(db, calado, f);
  em('2027-01-10T12:00:00Z');
  por(RESC); por(DAS_JAN); falhar(B27);
  await di.conferirMudancas(db, f, calado);
  igual('a primeira leitura de 2027 falha: a pasta fica no mapa e dezembro intacto', [resumoDe('2027'), lista('dpArquivos', '2026-12', '9003'), lista('dpArquivos', '2027-01', '9003')], [[['9003', 0]], [FOLHA], []]);
  bom(); por(ADIANT);
  await di.conferirMudancas(db, f, calado);
  igual('a próxima mudança nela a lê', [resumoDe('2027'), lista('dpArquivos', '2027-01', '9003').sort(), lista('fiscalArquivos', '2027-01', '9003')], [[['9003', 3]], [ADIANT, RESC].sort(), [DAS_JAN]]);

  falhar(B26);
  await di.varreduraCompleta(db, calado, f);
  igual('a madrugada falha em 2026: a empresa continua na raiz com os totais de antes', raiz().clientes.map(c => [c.codigo, c.arquivos]), [['9002', 1], ['9003', 2]]);
  const FERIAS = B27 + '/DEPARTAMENTO PESSOAL/01/Ferias.pdf';
  por(FERIAS);
  await di.conferirMudancas(db, f, calado);
  igual('e a mudança em 2027 não apaga dezembro', [lista('dpArquivos', '2026-12', '9003'), lista('fiscalArquivos', '2026-12', '9003'), lista('dpArquivos', '2027-01', '9003').length], [[FOLHA], [DAS], 3]);
  bom(); falhar(B27);
  await di.varreduraCompleta(db, calado, f);
  por(FGTS);
  await di.conferirMudancas(db, f, calado);
  igual('o inverso: falha em 2027, muda 2026, janeiro continua', [lista('dpArquivos', '2027-01', '9003').length, lista('fiscalArquivos', '2027-01', '9003'), lista('dpArquivos', '2026-12', '9003').length, resumoDe('2027')], [3, [DAS_JAN], 2, [['9003', 4]]]);

  // sem mudança nenhuma, a que falhou é lida de novo: até 3 vezes, de 10 em 10 min
  const minutos = n => { relogio += n * 60000; };
  tentadas = 0;
  await di.conferirMudancas(db, f, calado);
  igual('antes de 10 min não tenta', tentadas, 0);
  for (let i = 0; i < 8; i++) { minutos(11); await di.conferirMudancas(db, f, calado); }
  igual('com o Drive ainda ruim, para na terceira', tentadas, 3);
  await di.varreduraCompleta(db, calado, f);
  bom(); arq[B27 + '/novo.pdf'] = { id: B27 + '/novo.pdf', name: 'novo.pdf', parents: [B27], mimeType: 'application/pdf', size: '9' };
  minutos(11);
  await di.conferirMudancas(db, f, calado);
  igual('com o Drive bom, a próxima volta a lê sem esperar a madrugada', resumoDe('2027'), [['9003', 5]]);
  listas = 0; minutos(11);
  await di.conferirMudancas(db, f, calado);
  igual('e não a lê outra vez à toa', listas, 0);
  // a pasta que saiu do Drive sai do mapa mesmo depois de uma falha
  falhar(B27); await di.varreduraCompleta(db, calado, f); bom();
  Object.keys(arq).filter(id => id.startsWith(B27)).forEach(id => { delete arq[id]; });
  await di.varreduraCompleta(db, calado, f);
  igual('a pasta apagada sai do mapa e janeiro sai das listas', [raiz('2027').clientes, lista('dpArquivos', '2027-01', '9003'), lista('dpArquivos', '2026-12', '9003').length], [[], [], 2]);

  // o ano congelado do seletor, lido a pedido: a pasta que falha também fica
  por('2025/9003 - BAZAR INVENTADO/velho.pdf'); por('2025/9004 - OUTRA INVENTADA/velho.pdf');
  await di.mapearAnoAnterior(db, calado, { nome: '2025', id: '2025' });
  falhar('2025/9003'); await di.mapearAnoAnterior(db, calado, { nome: '2025', id: '2025' }); bom();
  igual('o ano congelado: a que falhou continua', resumoDe('2025'), [['9003', 1], ['9004', 1]]);

  // ---------- ⟳ no ano ao vivo inteiro: várias empresas ao mesmo tempo, uma empresa inteira por leitura (30/12/2026) ----------
  docs = { 'config/indiceDrive': { marcar: true, contas: false } }; arq = {}; mudancas = [];
  em('2027-01-12T12:00:00Z');
  const emp = (a, k) => a + '/' + (9100 + k) + ' - EMPRESA INVENTADA ' + k;
  for (let k = 0; k < 12; k++) {
    docs['clientes/m' + k] = { ativo: true, codigoOrigem: String(9100 + k), nome: 'EMPRESA INVENTADA ' + k };
    por(emp('2026', k) + '/DEPARTAMENTO PESSOAL/12/Folha.pdf'); por(emp('2027', k) + '/SOCIETÁRIO/FOLHA DE PAGAMENTO/2026/12/Compl.pdf');
  }
  const g = novoEstado();
  await di.varreduraCompleta(db, calado, g);
  await di.conferirMudancas(db, g, calado);
  let agora = 0, maximo = 0;
  drive.files.list = async a => { maximo = Math.max(maximo, ++agora); try { await new Promise(r => setTimeout(r, 2)); if (a.q.includes("'" + emp('2027', 5))) throw new Error('cota de mentira'); return await listar(a); } finally { agora--; } };
  const todas = await di.atenderPedidoDoMapa(db, calado, g, { pastaId: '2027' });
  bom();
  igual('⟳ no ano inteiro: seis pastas ao mesmo tempo', maximo, 6);
  igual('e o mapa e as listas certos, com a que falhou como estava', [todas, raiz('2027').clientes.map(c => c.arquivos), [...Array(12).keys()].map(k => lista('dpArquivos', '2026-12', String(9100 + k)).length)], [{ pastas: 12, arquivos: 12 }, Array(12).fill(1), Array(12).fill(2)]);

  // ---------- as listas por mês, direto ----------
  em('2027-01-05T12:00:00Z');
  const item = i => ({ i, n: i + '.pdf', c: 'DEPARTAMENTO PESSOAL/12', s: 1 });
  await dp.gravarArquivosDoDp(db, '77', new Map([['2026-12', [item('a')]]]), new Set(['2026']));
  await dp.gravarArquivosDoDp(db, '77', new Map([['2027-01', [item('b')]]]), new Set(['2027']));
  igual('ler só 2027 não tira dezembro', [lista('dpArquivos', '2026-12', '77'), lista('dpArquivos', '2027-01', '77')], [['a'], ['b']]);
  await gf.gravarGuiasDoFiscal(db, '77', new Map([['2026-12', [item('a')]]]), new Set(['2026']));
  await gf.gravarGuiasDoFiscal(db, '77', new Map(), new Set(['2027']));
  igual('nem a guia de dezembro', lista('fiscalArquivos', '2026-12', '77'), ['a']);
  const p26 = { ano: '2026', porMes: new Map([['2026-12', [item('a'), item('c')]]]) }, p27 = { ano: '2027', porMes: new Map([['2026-12', [item('b'), item('c')]]]) };
  igual('juntar dá o mesmo nas duas ordens e não repete', [dp.juntarAnos([p26, p27]).get('2026-12').map(a => a.i), dp.juntarAnos([p27, p26]).get('2026-12').map(a => a.i)], [['a', 'b', 'c'], ['a', 'b', 'c']]);
  const guia = i => ({ i, n: '12-2026.pdf', c: 'FISCAL/SIMPLES NACIONAL/01. DAS/12', s: 1 });
  igual('a mesma guia nas duas pastas conta uma vez, a do ano dela', gf.juntarAnos([{ ano: '2027', porMes: new Map([['2026-12', [guia('x27')]]]) }, { ano: '2026', porMes: new Map([['2026-12', [guia('x26')]]]) }]).get('2026-12').map(a => a.i), ['x26']);

  // ---------- os anos velhos sempre mapeados, sem gastar o banco (31/12/2026) ----------
  docs = { 'config/indiceDrive': { marcar: true, contas: false }, 'clientes/v1': { ativo: true, codigoOrigem: '9001', nome: 'PADARIA INVENTADA' } }; arq = {}; mudancas = [];
  em('2026-12-31T12:00:00Z');   // quinta-feira
  const V1 = '2024/9001 - PADARIA INVENTADA', V2 = '2024/9002 - OFICINA INVENTADA';
  por(FOLHA_12); por(V1 + '/a.pdf'); por(V2 + '/b.pdf'); por('2023/9001 - PADARIA INVENTADA/c.pdf'); arq['2027'] = { id: '2027', name: '2027', parents: ['root'], mimeType: PASTA };
  const v = novoEstado();
  const passar = min => { relogio += min * 60000; };
  const volta = async () => { await di.conferirMudancas(db, v, calado); await di.relerVelhas(db, v, calado); };
  const anoTem = ano => (raiz(ano) || { clientes: [] }).clientes.map(c => [c.codigo, c.arquivos]);
  await di.varreduraCompleta(db, calado, v);
  await di.mapearAnosVelhos(db, v, calado);
  igual('a madrugada mapeia sozinha os anos que faltam, menos o que ainda não começou', [anoTem('2024'), anoTem('2023'), raiz('2027')], [[['9001', 1], ['9002', 1]], [['9001', 1]], undefined]);
  igual('e o ano velho não vira ano ao vivo', raiz('2024').varreduraEm, undefined);
  leituras = []; gravacoes = [];
  await di.mapearAnosVelhos(db, v, calado);
  igual('na noite seguinte: uma leitura por ano e nenhuma gravação', [leituras.filter(x => /raiz-202[34]/.test(x)).length, gravacoes.length], [2, 0]);
  await volta(); leituras = []; gravacoes = []; passar(60);
  await volta();
  igual('sem mudança: nenhuma leitura do banco', leituras, []);
  gravacoes = []; por(V1 + '/novo.pdf'); mudou(V1 + '/a.pdf');
  await volta();
  igual('arquivo novo no ano velho aparece', anoTem('2024'), [['9001', 2], ['9002', 1]]);
  igual('duas leituras: o mapa do ano e a pasta; a outra empresa não é tocada', [leituras, gravacoes.some(x => x.includes('9002')), gravacoes.includes('driveIndice/raiz')], [['driveIndice/raiz-2024', 'driveIndice/' + V1], false, false]);
  leituras = []; por(V1 + '/outro.pdf'); await volta(); passar(1); por(V1 + '/mais.pdf'); await volta();
  igual('quem arruma a pasta velha não gasta a cada minuto', leituras, []);
  passar(10); await volta();
  igual('em 10 minutos entra tudo de uma vez', [anoTem('2024')[0], leituras.length], [['9001', 4], 2]);
  // a lixeira, a pasta nova, a renomeada e a apagada
  passar(11); const listarDeAntes = drive.files.list;
  drive.files.list = async q => { const r = await listarDeAntes(q); return { data: { files: r.data.files.filter(f => !f.trashed) } }; };
  arq[V1 + '/mais.pdf'].trashed = true; mudou(V1 + '/mais.pdf'); por('2024/9003 - BAZAR INVENTADO/d.pdf'); arq[V2].trashed = true; mudou(V2);
  await volta();
  igual('a lixeira, a pasta criada e a pasta apagada no ano velho', anoTem('2024'), [['9001', 3], ['9003', 1]]);
  passar(11); arq[V1].name = '9001 - PADARIA RENOMEADA'; mudou(V1); await volta();
  igual('a renomeada', raiz('2024').clientes[0].nome, 'PADARIA RENOMEADA');
  // o Drive falha no meio: a mudança não se perde
  passar(11); por(V1 + '/tarde.pdf'); const listarBom = drive.files.list; drive.files.list = async () => { throw new Error('cota de mentira'); };
  await volta(); igual('na falha a pasta fica como estava', anoTem('2024')[0], ['9001', 3]);
  drive.files.list = listarBom; passar(11); await volta();
  igual('e entra na vez seguinte', anoTem('2024')[0], ['9001', 4]);
  // apagado de vez o Drive não diz de onde: acerta no domingo
  delete arq[V1 + '/tarde.pdf']; mudou(V1 + '/tarde.pdf'); passar(11); await volta();
  em('2027-01-03T12:00:00Z'); await di.mapearAnosVelhos(db, v, calado);
  igual('o domingo confere todos', anoTem('2024')[0], ['9001', 3]);
  drive.files.list = listarDeAntes;

  console.log('\nvirada do ano: ' + (total - falhas) + '/' + total + ' passaram.');
  process.exit(falhas ? 1 : 0);
})().catch(err => { console.error('ERRO NO TESTE', err); process.exit(1); });
