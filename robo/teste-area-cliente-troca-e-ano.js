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
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'area-ano-'));
const drive = path.join(raiz, 'Meu Drive');
const por = (ano, ...p) => { const a = path.join(drive, String(ano), '58 - EMPRESA DE TESTE', ...p); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, ano + p.join('')); return a; };
const joga = f => { try { f(); return ''; } catch (e) { return 'erro'; } };

(async () => {
  // ---------- 1. a troca do link ----------
  const db = banco({ ...espelhoVelho(), 'areasClientePorEmpresa/58': { token: NOVO } });
  igual('troca: o antigo sai', await limpar(db), [VELHO]);
  igual('troca: vai só o que o robô não refaz, e só da empresa do link novo', noNovo(db), ['documentos/env-58-abc', 'documentos/env-58-abc~0', 'documentos/env-58-abc~1', 'documentos/rec1', 'documentos/rec1~0',
    'envios/rec1', 'guias/dae-2-2026-12-58', 'guias/dam-2026-12-58', 'guias/das-2026-12-58', 'guias/das-2026-12-58/pdf/0']);
  igual('troca: não troca o que o link novo já tinha', db.docs.get(n + 'guias/dam-2026-12-58').valor, 2);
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
  igual('1º de janeiro, sem a pasta do ano novo: a certidão válida continua; a já vencida não volta', A.certidoesDaPasta(58, o).map(c => [c.id, c.validoAte]), [['cert-58-federal', '2027-04-15']]);
  igual('1º de janeiro: o documento do escritório continua', A.arquivosDoEscritorio(58, o).map(d => d.arquivo), [doAnoPassado]);
  igual('empresa sem pasta: lista vazia, sem erro', [A.certidoesDaPasta(5, o), A.arquivosDoEscritorio(5, o)], [[], []]);

  por(2027, 'SOCIETÁRIO', 'CERTIDÕES', 'FEDERAL', 'VENC 20-06-2027.pdf');
  const deste = por(2027, 'ÁREA DO CLIENTE', 'DO ESCRITÓRIO', 'FISCAL', 'Aviso.pdf');
  igual('uma certidão por órgão, a de validade mais longe entre os dois anos', A.certidoesDaPasta(58, o).map(c => c.validoAte), ['2027-06-20']);
  igual('o mesmo nome nos dois anos: vale o deste ano', A.arquivosDoEscritorio(58, o).map(d => d.arquivo), [deste]);
  for (let i = 0; i < 60; i++) por(2027, 'ÁREA DO CLIENTE', 'DO ESCRITÓRIO', 'DP', 'doc' + i + '.pdf');
  por(2026, 'ÁREA DO CLIENTE', 'DO ESCRITÓRIO', 'CONTÁBIL', 'antigo.pdf');
  const muitos = A.arquivosDoEscritorio(58, o);
  igual('o limite de 60 vale depois de juntar, com os deste ano na frente', [muitos.length, muitos.every(d => d.arquivo.includes(path.sep + '2027' + path.sep))], [60, true]);

  // o Drive fora do ar (ou ainda subindo, vazio) não é pasta vazia
  const fora = { drive: path.join(raiz, 'nao-existe'), hoje };
  fs.mkdirSync(path.join(raiz, 'vazio'));
  igual('Drive fora do ar: joga erro em vez de dizer que não há nada', [joga(() => A.certidoesDaPasta(58, fora)), joga(() => A.arquivosDoEscritorio(58, fora)), joga(() => A.certidoesDaPasta(58, { drive: path.join(raiz, 'vazio'), hoje }))], ['erro', 'erro', 'erro']);
  const noEspelho = new Set(['esc-1', 'esc-2', 'nfse-1', 'nfse-2']);
  const sai = (vivos, falhou) => { const r = A.saidaDoEscritorio(noEspelho, new Set(vivos), falhou); return [r.saem, [...r.ficam].sort()]; };
  igual('com a leitura boa, o que a equipe tirou sai', sai(['esc-1', 'nfse-1'], false), [['esc-2', 'nfse-2'], ['esc-1', 'nfse-1']]);
  igual('com a leitura que falhou, só a nota velha sai', sai(['nfse-1'], true), [['nfse-2'], ['esc-1', 'esc-2', 'nfse-1']]);

  fs.rmSync(raiz, { recursive: true, force: true });
  console.log(falhas ? falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU  ' + (e.stack || e)); process.exit(1); });
