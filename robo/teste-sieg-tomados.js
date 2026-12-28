// Testes do "Só tomados" do Baixar XMLs do SIEG (28/12/2026): o robô baixa só os CT-e e as NFS-e, e o resumo do mês no nads não
// perde o resto. As peças e o pedido inteiro, com o banco, o portal e o Drive de mentira (uma pasta temporária). Rode:
//   node teste-sieg-tomados.js      (sem rede e sem banco)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sieg-tomados-'));
const DRIVE = path.join(TMP, 'Meu Drive', 'Claudio Secretario');
fs.mkdirSync(DRIVE, { recursive: true });
fs.mkdirSync(path.join(TMP, 'robo'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'cred.json'), JSON.stringify({ apiKey: 'x', clientId: 'x', secretKey: 'x' }));
Object.assign(process.env, { NADS_LOCAL: TMP, PASTA_DESTINO: DRIVE, SIEG_CREDENCIAIS: path.join(TMP, 'cred.json'), RTC_DESLIGADA: 'sim', SIEG_INDICE_CONTROLE: path.join(TMP, 'indice'), ARQUIVO_RAIZ: TMP });
// nada de rede: a API responde erro
require('https').request = () => { throw new Error('sem rede no teste'); };
const nada = () => {};
const falso = (modulo, exporta) => { const f = require.resolve(modulo); require.cache[f] = { id: f, filename: f, loaded: true, exports: exporta }; };
falso('./painel', { modulo: nada, fazendoPor: nada, atividade: nada });
falso('./pausa-local', { estaPausado: () => false, quandoRetomar: nada });
falso('./clientes-cache', { clientesAtivos: async () => [{ data: () => ({ codigo: '9001', nome: 'EMPRESA FICTICIA', documento: '11222333000181' }) }] });
const ibs = [];
falso('./sieg-ibscbs', { conferirEGravar: async x => { ibs.push(x.id); } });
falso('./sci', { enviarAoIntegra: async () => {} });

const sp = require('./sieg-portal');
const sx = require('./sieg-xmls');
const S = require('./sieg');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); }
}

// ---------- o banco de mentira ----------
function banco() {
  const cols = new Map();
  const ouvintes = [];
  let n = 0;
  const col = nome => { if (!cols.has(nome)) cols.set(nome, new Map()); return cols.get(nome); };
  const copia = x => JSON.parse(JSON.stringify(x));
  const por = (o, k, v) => { const p = k.split('.'); let a = o; for (const x of p.slice(0, -1)) a = a[x] = a[x] && typeof a[x] === 'object' ? a[x] : {}; a[p[p.length - 1]] = v; };
  const avisar = nome => { for (const o of ouvintes) if (o.nome === nome) setImmediate(() => o.fn(o.q._ver())); };
  const docRef = (nome, id) => ({
    id, get: async () => snap(nome, id),
    set: async (d, op) => { col(nome).set(id, op && op.merge ? { ...(col(nome).get(id) || {}), ...copia(d) } : copia(d)); avisar(nome); },
    create: async d => { col(nome).set(id, copia(d)); },
    update: async d => { const x = col(nome).get(id); if (!x) throw new Error('não existe: ' + nome + '/' + id); for (const [k, v] of Object.entries(copia(d))) por(x, k, v); avisar(nome); },
    delete: async () => { col(nome).delete(id); },
    collection: sub => consulta(nome + '/' + id + '/' + sub),
  });
  const snap = (nome, id) => { const x = col(nome).get(id); const c = x && copia(x); return { id, exists: !!x, ref: docRef(nome, id), data: () => c }; };
  const consulta = (nome, filtros = []) => {
    const q = {
      doc: id => docRef(nome, id),
      add: async d => { const id = 'auto' + (++n); await docRef(nome, id).set(d); return docRef(nome, id); },
      where: (k, op, v) => consulta(nome, [...filtros, [k, op, v]]), limit: () => q, orderBy: () => q, startAfter: () => q,
      _ver: () => {
        const docs = [...col(nome)].filter(([, d]) => filtros.every(([k, op, v]) => { const x = k.split('.').reduce((a, p) => (a == null ? a : a[p]), d); return op === '==' ? x === v : x != null && (op === '<=' ? x <= v : x >= v); })).map(([id]) => snap(nome, id));
        return { docs, empty: !docs.length, size: docs.length, forEach: f => docs.forEach(f) };
      },
      get: async () => q._ver(),
      onSnapshot: fn => { const o = { nome, q, fn }; ouvintes.push(o); setImmediate(() => fn(q._ver())); return () => ouvintes.splice(ouvintes.indexOf(o), 1); },
    };
    return q;
  };
  return { collection: nome => consulta(nome), runTransaction: f => f({ get: r => r.get(), update: (r, d) => { void r.update(d); } }), ver: (nome, id) => col(nome).get(id), col };
}

// ---------- as notas (inventadas) ----------
const EU = '11222333000181', OUTRO = '11444777000161';
const chave = (modelo, num, emit) => '312611' + emit + modelo + '001' + String(num).padStart(9, '0') + '1' + '12345678' + '0';
const nfe = num => '<NFe><infNFe Id="NFe' + chave('55', num, OUTRO) + '"><ide><mod>55</mod><serie>1</serie><nNF>' + num + '</nNF><dhEmi>2026-11-05T10:00:00-03:00</dhEmi></ide><emit><CNPJ>' + OUTRO + '</CNPJ><xNome>F</xNome></emit><dest><CNPJ>' + EU + '</CNPJ><xNome>E</xNome></dest><total><ICMSTot><vNF>10.00</vNF></ICMSTot></total></infNFe></NFe>';
const cte = num => '<CTe><infCte Id="CTe' + chave('57', num, OUTRO) + '"><ide><mod>57</mod><serie>1</serie><nCT>' + num + '</nCT><dhEmi>2026-11-06T10:00:00-03:00</dhEmi><toma3><toma>3</toma></toma3></ide><emit><CNPJ>' + OUTRO + '</CNPJ><xNome>T</xNome></emit><dest><CNPJ>' + EU + '</CNPJ><xNome>E</xNome></dest><vPrest><vTPrest>5.00</vTPrest></vPrest></infCte></CTe>';
const nfse = (num, prestador, tomador) => '<NFSe><infNFSe Id="NFS' + num + '"><nNFSe>' + num + '</nNFSe><dhProc>2026-11-17T10:00:00-03:00</dhProc><emit><CNPJ>' + prestador + '</CNPJ><xNome>P</xNome></emit><DPS><infDPS><toma><CNPJ>' + tomador + '</CNPJ><xNome>T</xNome></toma><serv><cServ><xDescServ>S</xDescServ></cServ></serv><valores><vServPrest><vServ>950.00</vServ></vServPrest></valores></infDPS></DPS></infNFSe></NFSe>';
const notas = r => ({ emitidas: r.emitidas.map(n => n.tipo + ' ' + n.numero).sort(), recebidas: r.recebidas.map(n => n.tipo + ' ' + n.numero).sort() });
const DO_MES = { 'NF-e': [nfe(1), nfe(2)], 'CT-e': [cte(3)], 'NFS-e': [nfse(45, OUTRO, EU), nfse(7, EU, OUTRO)] };

const esperar = async (cond, oQue) => { for (let i = 0; i < 1000; i++) { if (cond()) return; await new Promise(r => setTimeout(r, 10)); } throw new Error('não terminou: ' + oQue); };

(async () => {
  // ---------- as peças ----------
  const v = sx.VERSAO_DO_RESUMO;
  const mes = { resumo: v, emitidas: [], recebidas: [] };
  const p = { tipo: 'xmls', notas: 'tomados' };
  igual('com o resumo do mês, só os tomados', S.podeSoTomados(p, mes), true);
  igual('sem o resumo, na versão antiga, de madrugada ou pedindo tudo: baixa tudo', [S.podeSoTomados(p, null), S.podeSoTomados(p, { ...mes, resumo: v - 1 }), S.podeSoTomados({ ...p, madrugada: true }, mes), S.podeSoTomados({ tipo: 'xmls' }, mes)], [false, false, false, false]);
  igual('os repetidos: um que quer tudo vale por todos', [S.algumQuerTudo([p, p]), S.algumQuerTudo([p, { tipo: 'xmls' }])], [false, true]);

  // ---------- o pedido inteiro ----------
  const pediu = [], pdfs = [];
  sp.xmlsPeloPortal = async (doc, comp, aoAndar, lerZip, soTipos) => {
    pediu.push(soTipos || 'tudo');
    return { ...sp.montarXmls(doc, Object.entries(DO_MES).filter(([k]) => !soTipos || soTipos.includes(k)).flatMap(([, x]) => x)), doDrive: 0, tiposDoDrive: [], tiposQueFalharam: [], falhasDoPortal: [] };
  };
  // o CT-e ganha o DACTE, com a chave no nome
  const doCte = await require('./sieg-pdfs').pdfsDasNotas([{ nome: chave('57', 3, OUTRO) + '-cte.xml', xml: cte(3) }]);
  igual('o PDF do CT-e', [doCte.falhas, doCte.pdfs.map(x => [x.nome, x.dados.subarray(0, 5).toString()])], [[], [[chave('57', 3, OUTRO) + '.pdf', '%PDF-']]]);
  require('./sieg-pdfs').pdfsDasNotas = async lista => { pdfs.push(lista.length); return { pdfs: [], falhas: [] }; };
  const db = banco();
  const log = [];
  const parar = S.iniciarSieg({ db, log: (...a) => log.push(a.join(' ')) });
  const ID = '9001_2026-11';
  const PASTA = path.join(DRIVE, '2026-11', 'EMPRESA FICTICIA');
  const ZIP = path.join(PASTA, 'SIEG 2026-11 - EMPRESA FICTICIA.zip');
  const pedir = async (id, mais) => {
    await db.collection('pedidosSieg').doc(id).set({ status: 'pendente', tipo: 'xmls', codigo: '9001', competencia: '2026-11', criadoEm: new Date().toISOString(), criadoPorUid: 'u', ...mais });
    await esperar(() => { const x = db.ver('pedidosSieg', id); return x.status === 'erro' || (x.status === 'concluido' && x.drive && x.drive.pronto); }, id + ' ' + JSON.stringify(db.ver('pedidosSieg', id)) + '\n' + log.join('\n'));
    await new Promise(r => setTimeout(r, 150));
    return db.ver('pedidosSieg', id);
  };

  // 1) a primeira vez do mês: pediu os tomados, mas o nads não tem nada: vem tudo, e o pedido diz que o .zip tem tudo
  let r = await pedir('p1', { notas: 'tomados' });
  igual('1ª vez: baixa o mês todo', [r.status, r.erro || '', r.notas, pediu, r.numeros.xmls], ['concluido', '', 'tudo', ['tudo'], 5]);
  igual('1ª vez: o resumo do mês', notas(db.ver('siegNotas', ID)), { emitidas: ['NFS-e 7'], recebidas: ['CT-e 3', 'NF-e 1', 'NF-e 2', 'NFS-e 45'] });
  igual('1ª vez: o .zip do mês na pasta', fs.existsSync(ZIP), true);
  await db.collection('siegNotas').doc(ID).update({ sci: { marca: 1 }, em: '2026-11-30T00:00:00.000Z' });
  const zipAntes = fs.readFileSync(ZIP), contagemAntes = JSON.stringify(db.ver('siegContagens', ID)), saidasAntes = JSON.stringify(db.ver('siegSaidas', ID));
  const ibsAntes = ibs.length;

  // 2) só os tomados: chegou um CT-e novo e a NF-e 2 sumiu do SIEG (não é da conta deste pedido)
  DO_MES['CT-e'].push(cte(4));
  DO_MES['NF-e'].pop();
  pediu.length = 0; pdfs.length = 0;
  r = await pedir('p2', { notas: 'tomados' });
  igual('tomados: só os dois tipos', [r.status, r.erro || '', r.notas, pediu, r.numeros.xmls], ['concluido', '', 'tomados', [['CT-e', 'NFS-e']], 4]);
  igual('tomados: o PDF só do que o cliente recebeu (os 2 CT-e e a NFS-e tomada)', pdfs[0], 3);
  igual('tomados: para o Drive não vai o PDF do CT-e (só as 2 NFS-e)', pdfs[1], 2);
  igual('tomados: o .zip foi entregue, com o documento da empresa', [r.zip.partes, r.zip.doc], [[ID + '~zip~01'], EU]);
  const n = db.ver('siegNotas', ID);
  igual('tomados: o resumo ganha o CT-e e guarda as NF-e', notas(n), { emitidas: ['NFS-e 7'], recebidas: ['CT-e 3', 'CT-e 4', 'NF-e 1', 'NF-e 2', 'NFS-e 45'] });
  igual('tomados: o resto do documento fica', [n.sci, n.em, n.resumo], [{ marca: 1 }, '2026-11-30T00:00:00.000Z', v]);
  igual('tomados: a contagem e as saídas do mês não mudam', [JSON.stringify(db.ver('siegContagens', ID)), JSON.stringify(db.ver('siegSaidas', ID))], [contagemAntes, saidasAntes]);
  igual('tomados: o CT-e novo vai para o Drive e o .zip do mês fica como estava', [fs.existsSync(path.join(PASTA, chave('57', 4, OUTRO) + '-cte.xml')), fs.readFileSync(ZIP).equals(zipAntes)], [true, true]);
  igual('tomados: não refaz a conferência do IBS/CBS do mês', ibs.length, ibsAntes);

  // 3) sem a escolha, o mês todo, como antes
  pediu.length = 0;
  r = await pedir('p3', {});
  igual('tudo: sem tipos escolhidos', [r.status, r.erro || '', pediu], ['concluido', '', ['tudo']]);

  parar();
  console.log(falhas ? falhas + ' de ' + total + ' falharam' : total + ' testes, todos passaram');
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* o Windows ainda segura */ }
  process.exit(falhas ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
