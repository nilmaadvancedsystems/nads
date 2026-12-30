// Testes da troca do link (as guias, os documentos e os recibos vão para o novo) e da virada do ano (as certidões e os
// documentos do escritório do ano anterior continuam). Rode antes de publicar:  node teste-area-cliente-troca-e-ano.js
// Não acessa o banco nem o Drive: um banco em memória e uma pasta temporária. As dependências de fora que faltarem nesta
// máquina viram um módulo vazio só aqui.
const Module = require('module');
const fs = require('fs');
const os = require('os');
const path = require('path');
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'area-ano-'));
const drive = path.join(raiz, 'Meu Drive');
process.env.ARQUIVO_DRIVE = drive;
const A = require('./area-cliente');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}

/** Um banco em memória: caminho → dados. */
function banco(inicio, { quebraAoGravar = null } = {}) {
  const docs = new Map(Object.entries(inicio));
  const foto = c => ({ id: c.split('/').pop(), exists: docs.has(c), data: () => docs.get(c), get: k => (docs.get(c) || {})[k], ref: doc(c) });
  const doc = c => ({
    id: c.split('/').pop(), get: async () => foto(c), collection: n => col(c + '/' + n),
    set: async (d, o) => { if (quebraAoGravar && quebraAoGravar.test(c)) throw new Error('UNAVAILABLE'); docs.set(c, o && o.merge ? { ...docs.get(c), ...d } : d); },
  });
  const col = (base, filtro = () => true) => ({
    doc: i => doc(base + '/' + i),
    where: (k, _, v) => col(base, x => filtro(x) && x[k] === v),
    get: async () => ({ docs: [...docs.keys()].filter(c => c.startsWith(base + '/') && !c.slice(base.length + 1).includes('/') && filtro(docs.get(c))).map(foto) }),
  });
  return { docs, collection: n => col(n), runTransaction: async f => f({ get: r => r.get(), set: (r, d) => r.set(d) }),
    recursiveDelete: async r => { for (const c of [...docs.keys()]) if (c.startsWith('areasCliente/' + r.id + '/')) docs.delete(c); } };
}

const VELHO = '1'.repeat(40), NOVO = '2'.repeat(40);
const v = 'areasCliente/' + VELHO + '/', n = 'areasCliente/' + NOVO + '/';
const espelhoVelho = () => ({
  ['areasCliente/' + NOVO]: { codigos: [58] },
  [v + 'guias/das-2026-12-58']: { tipo: 'DAS', valor: 100, pagoEm: '' }, [v + 'guias/das-2026-12-58/pdf/0']: { base64: 'QQ==', n: 0, total: 1 },
  [v + 'guias/dae-2-2026-12-58']: { tipo: 'DAE', valor: 20 },
  [v + 'guias/dam-2026-12-58']: { tipo: 'DAM', valor: 1 }, [n + 'guias/dam-2026-12-58']: { tipo: 'DAM', valor: 2 },
  [v + 'guias/das-2026-12-59']: { tipo: 'DAS', valor: 9 },
  [v + 'guias/pedido1']: { tipo: 'FGTS', valor: 5 }, [v + 'guias/hon-2026-12-58']: { tipo: 'HON', valor: 7 },
  [v + 'documentos/env-58-abc']: { tipo: 'enviado', partes: 2 }, [v + 'documentos/env-58-abc~0']: { n: 0, de: 'env-58-abc' }, [v + 'documentos/env-58-abc~1']: { n: 1, de: 'env-58-abc' },
  [v + 'documentos/env-59-abc']: { tipo: 'enviado', partes: 0 }, [v + 'documentos/dp-1']: { tipo: 'dp', partes: 0 },
  [v + 'documentos/rec1']: { tipo: 'mandado', partes: 1 }, [v + 'documentos/rec1~0']: { n: 0, de: 'rec1' },
  [v + 'envios/rec1']: { id: 'rec1', nome: 'extrato.pdf' }, [v + 'envios/rec2']: { id: 'rec2', nome: 'de outra.pdf' },
  'areaClienteRecebidos/rec1': { token: VELHO, codigo: 58, nome: 'extrato.pdf' }, 'areaClienteRecebidos/rec2': { token: VELHO, codigo: 59 },
});
const noNovo = db => [...db.docs.keys()].filter(c => c.startsWith(n)).map(c => c.slice(n.length)).sort();
const limpar = db => A.limparEspelhosOrfaos(db, new Set([NOVO]), () => {}, { so: [VELHO], pausaMs: 0 });

// ---------- o Drive de mentira: 2026 e 2027 ----------
const por = (ano, ...p) => { const a = path.join(drive, String(ano), '58 - EMPRESA DE TESTE', ...p); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, ano + p.join('')); return a; };
const joga = async f => { try { await f(); return ''; } catch (e) { return 'erro'; } };

(async () => {
  // ---------- 1. a troca do link ----------
  const db = banco({ ...espelhoVelho(), 'areasClientePorEmpresa/58': { token: NOVO } });
  igual('troca: o antigo sai', await limpar(db), [VELHO]);
  igual('troca: vai só o que o robô não refaz, e só da empresa do link novo', noNovo(db), ['documentos/env-58-abc', 'documentos/env-58-abc~0', 'documentos/env-58-abc~1', 'documentos/rec1', 'documentos/rec1~0',
    'envios/rec1', 'guias/dae-2-2026-12-58', 'guias/dam-2-2026-12-58', 'guias/dam-2026-12-58', 'guias/das-2026-12-58', 'guias/das-2026-12-58/pdf/0']);
  igual('troca: não troca o que o link novo já tinha', db.docs.get(n + 'guias/dam-2026-12-58').valor, 2);
  igual('troca: o DAM de outro valor não fica para trás, vai ao lado', db.docs.get(n + 'guias/dam-2-2026-12-58'), { tipo: 'DAM', valor: 1, id: 'dam-2-2026-12-58' });
  const repetida = banco({ ...espelhoVelho(), [n + 'guias/dam-2026-12-58']: { tipo: 'DAM', valor: 1 }, 'areasClientePorEmpresa/58': { token: NOVO } });
  await limpar(repetida);
  igual('troca: a mesma guia não dobra', noNovo(repetida).filter(c => c.includes('/dam')), ['guias/dam-2026-12-58']);
  igual('troca: o recebido aponta para o link novo (a recusa e a aprovação chegam ao cliente)', [db.docs.get('areaClienteRecebidos/rec1').token, db.docs.get('areaClienteRecebidos/rec1').nome, db.docs.get('areaClienteRecebidos/rec2').token], [NOVO, 'extrato.pdf', VELHO]);

  const revogado = banco(espelhoVelho());
  const antes = noNovo(revogado);
  igual('revogado, sem link novo: nada é copiado e o espelho sai', [await limpar(revogado), noNovo(revogado)], [[VELHO], antes]);

  const quebrado = banco({ ...espelhoVelho(), 'areasClientePorEmpresa/58': { token: NOVO } }, { quebraAoGravar: new RegExp(NOVO + '/documentos/env-58-abc~1') });
  igual('a cópia falhou: o antigo fica para a varredura seguinte', [await limpar(quebrado), quebrado.docs.has(v + 'documentos/env-58-abc'), quebrado.docs.has(n + 'documentos/env-58-abc')], [[], true, false]);

  // ---------- 2. a virada do ano ----------
  const hoje = new Date(2027, 0, 1);
  const o = { drive, hoje };
  por(2026, 'SOCIETÁRIO', 'CERTIDÕES', 'FEDERAL', 'VENC 15-04-2027.pdf');
  por(2026, 'SOCIETÁRIO', 'CERTIDÕES', 'MUNICIPAL', 'VENC 10-12-2026.pdf');
  const doAnoPassado = por(2026, 'ÁREA DO CLIENTE', 'DO ESCRITÓRIO', 'FISCAL', 'Aviso.pdf');
  igual('1º de janeiro, sem a pasta do ano novo: a certidão válida continua; a já vencida não volta', (await A.certidoesDaPasta(58, o)).map(c => [c.id, c.validoAte]), [['cert-58-federal', '2027-04-15']]);
  igual('1º de janeiro: o documento do escritório continua', (await A.arquivosDoEscritorio(58, o)).map(d => d.arquivo), [doAnoPassado]);
  igual('empresa sem pasta: lista vazia, sem erro', [await A.certidoesDaPasta(5, o), await A.arquivosDoEscritorio(5, o)], [[], []]);

  por(2027, 'SOCIETÁRIO', 'CERTIDÕES', 'FEDERAL', 'VENC 20-06-2027.pdf');
  const deste = por(2027, 'ÁREA DO CLIENTE', 'DO ESCRITÓRIO', 'FISCAL', 'Aviso.pdf');
  igual('uma certidão por órgão, a de validade mais longe entre os dois anos', (await A.certidoesDaPasta(58, o)).map(c => c.validoAte), ['2027-06-20']);
  // o mesmo nome nos dois anos (30/12/2026, decisão do dono: manter os dois), e o de 2026 com o id de sempre
  const osDois = await A.arquivosDoEscritorio(58, o);
  const idDo = require('./gerado/danfse').idDoDocumentoDoEscritorio;
  igual('o mesmo nome nos dois anos: ficam os dois', osDois.map(d => d.arquivo), [deste, doAnoPassado]);
  igual('o de 2026 não muda de id; o de 2027 leva o ano', osDois.map(d => d.id), [idDo(58, 'FISCAL/Aviso.pdf', 2027), idDo(58, 'FISCAL/Aviso.pdf')]);
  igual('a limpeza não tira nenhum dos dois', A.saidaDoEscritorio(new Set([idDo(58, 'FISCAL/Aviso.pdf')]), new Set(osDois.map(d => d.id)), false).saem, []);
  igual('a publicação imediata dá o mesmo id do robô do PC', [2027, 2026].map(ano => require('./envios-do-nads').documentoDoEscritorioNoEspelho('58', 'fiscal', 'Aviso.pdf', Buffer.from('x'), 'T', idDo, ano).doc.id), osDois.map(d => d.id));
  for (let i = 0; i < 60; i++) por(2027, 'ÁREA DO CLIENTE', 'DO ESCRITÓRIO', 'DP', 'doc' + i + '.pdf');
  por(2026, 'ÁREA DO CLIENTE', 'DO ESCRITÓRIO', 'CONTÁBIL', 'antigo.pdf');
  const muitos = await A.arquivosDoEscritorio(58, o);
  igual('o limite de 60 vale depois de juntar, com os deste ano na frente', [muitos.length, muitos.every(d => d.arquivo.includes(path.sep + '2027' + path.sep))], [60, true]);

  // a pasta que nasce no ano novo leva o nome da do ano anterior (30/12/2026), na Área e no FGTS
  const daFgts = require('./fgts-claude')._teste.pastaDoCliente;
  for (const nome of ['61 - NOME ANTIGO', '610 - OUTRA EMPRESA', '62 - DUAS A', '62 - DUAS B']) fs.mkdirSync(path.join(drive, '2026', nome));
  for (const [onde, f] of [['Área', A.pastaDoCliente], ['FGTS', daFgts]]) {
    const nomeDe = cod => path.basename(f('2027', cod, 'Nome Novo Ltda'));
    igual(onde + ': a do ano, a do ano anterior, com duas no anterior e sem nenhuma', ['58', '61', '62', '63'].map(nomeDe), ['58 - EMPRESA DE TESTE', '61 - NOME ANTIGO', '62 - Nome Novo Ltda', '63 - Nome Novo Ltda']);
  }

  // a baixa do documento do mês e a recusa (30/12/2026)
  const doMes = (extrato, det) => {
    let doc = { extrato, clienteId: 'c1', ...(det ? { detalhes: { extrato: det, comprovante: { origem: 'gmail' } } } : {}) };
    const ref = {};
    const mescla = (a, b) => { const r = { ...a }; for (const [k, x] of Object.entries(b)) r[k] = x && typeof x === 'object' && !Array.isArray(x) ? mescla(r[k] || {}, x) : x; return r; };
    const bd = { collection: () => ({ doc: () => ref }), runTransaction: async f => f({ get: async () => ({ data: () => doc }), set: (_, d, o) => {
      if (o.merge) { doc = mescla(doc, d); return; }
      doc = { ...doc };
      for (const c of o.mergeFields) { const [a, b] = c.split('.'); if (b) doc[a] = { ...doc[a], [b]: d[a][b] }; else doc[a] = d[a]; }
    } }) };
    return { ler: () => [doc.extrato, (doc.detalhes || {}).extrato], outro: () => (doc.detalhes || {}).comprovante,
      mandar: arquivo => A.baixarPelaArea(bd, 'c1_2026-12', 'extrato', { cliente: { id: 'c1', nome: 'EMPRESA DE TESTE' }, competencia: '2026-12', em: 'T', arquivo }),
      recusar: arquivo => A.desfazerBaixaDaArea(bd, 'c1_2026-12', 'extrato', { arquivo, em: 'R', motivo: 'errado' }) };
  };
  const gmail = { origem: 'gmail', arquivos: ['certo.pdf'] };
  const m1 = doMes(true, gmail);
  await m1.mandar('errado.pdf');
  igual('já recebido por outro caminho: o envio e a recusa não mexem', [m1.ler(), await m1.recusar('errado.pdf'), m1.ler()], [[true, gmail], false, [true, gmail]]);
  const mao = doMes(true);
  await mao.mandar('a.pdf');
  igual('marcado à mão: fica', mao.ler(), [true, undefined]);
  const m2 = doMes(false, null);
  await m2.mandar('a.pdf'); await m2.mandar('b.pdf'); await m2.mandar('b.pdf');
  igual('dois arquivos da Área: os dois na lista', m2.ler(), [true, { origem: 'areaCliente', em: 'T', arquivos: ['a.pdf', 'b.pdf'] }]);
  igual('recusar um deixa o outro valendo', [await m2.recusar('a.pdf'), m2.ler()[0], m2.ler()[1].arquivos], [false, true, ['b.pdf']]);
  igual('recusar o último reabre', [await m2.recusar('b.pdf'), m2.ler()[0], m2.ler()[1].motivo], [true, false, 'errado']);
  await m2.mandar('c.pdf');
  igual('depois da recusa, a lista é nova', m2.ler(), [true, { origem: 'areaCliente', em: 'T', arquivos: ['c.pdf'] }]);
  const m3 = doMes(false, { origem: 'areaCliente', recusadoEm: 'R' });
  await m3.mandar('d.pdf');
  igual('os outros documentos do mês ficam', m3.outro(), { origem: 'gmail' });

  // o Drive fora do ar (ou ainda subindo, vazio) não é pasta vazia
  const fora = { drive: path.join(raiz, 'nao-existe'), hoje };
  fs.mkdirSync(path.join(raiz, 'vazio'));
  igual('Drive fora do ar: joga erro em vez de dizer que não há nada', [await joga(() => A.certidoesDaPasta(58, fora)), await joga(() => A.arquivosDoEscritorio(58, fora)), await joga(() => A.certidoesDaPasta(58, { drive: path.join(raiz, 'vazio'), hoje }))], ['erro', 'erro', 'erro']);
  const noEspelho = new Set(['esc-1', 'esc-2', 'nfse-1', 'nfse-2']);
  const sai = (vivos, falhou) => { const r = A.saidaDoEscritorio(noEspelho, new Set(vivos), falhou); return [r.saem, [...r.ficam].sort()]; };
  igual('com a leitura boa, o que a equipe tirou sai', sai(['esc-1', 'nfse-1'], false), [['esc-2', 'nfse-2'], ['esc-1', 'nfse-1']]);
  igual('com a leitura que falhou, só a nota velha sai', sai(['nfse-1'], true), [['nfse-2'], ['esc-1', 'esc-2', 'nfse-1']]);

  fs.rmSync(raiz, { recursive: true, force: true });
  console.log(falhas ? falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU  ' + (e.stack || e)); process.exit(1); });
