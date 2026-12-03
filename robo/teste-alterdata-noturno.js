// Teste do Balancete e Razão do Alterdata tirados do backup (02/12/2026): o texto do COPY, as somas, o razão, as partes e a
// gravação, com dados inventados e um banco de mentira. node teste-alterdata-noturno.js
'use strict';
const assert = require('assert');
const m = require('./alterdata-noturno');

const testes = [];
const teste = (nome, f) => testes.push([nome, f]);

teste('escolhe o backup mais novo que já está parado', () => {
  const agora = Date.parse('2026-12-02T03:30:00');
  const a = (nome, haMin) => ({ nome, mtimeMs: agora - haMin * 60000, tamanho: 10 });
  const b = m.escolherBackup([a('ALTERDATA_PACK[2026.12.01.00.00.11].postgres.bcir', 1500), a('ALTERDATA_PACK[2026.12.02.00.00.06].postgres.bcir', 85),
    a('ALTERDATA_PACK[2026.12.02.12.00.00].postgres.bcir', 2), a('outra coisa.txt', 999)], agora);
  assert.strictEqual(b.nome, 'ALTERDATA_PACK[2026.12.02.00.00.06].postgres.bcir');
  assert.strictEqual(b.dia, '2026-12-02');
  assert.strictEqual(m.escolherBackup([], agora), null);
});

teste('só os dados das tabelas das empresas saem do índice', () => {
  const indice = ['1; 1259 1 TABLE wcont mv00292 x', '2; 0 1 TABLE DATA wcont mv00292 x', '3; 0 2 TABLE DATA wcont mv00293 x', '4; 0 3 TABLE DATA wcont contas x',
    '5; 0 4 TABLE DATA wcont empcont x', '6; 0 5 TABLE DATA wdp salario x', '7; 0 6 TABLE DATA wphd empresa x'].join('\r\n');
  const r = m.selecionarDoIndice(indice, [292]);
  assert.deepStrictEqual(r.linhas.map(l => l.split(';')[0]), ['2', '4', '5', '7']);
  assert.deepStrictEqual(r.faltam, ['wcont.lt00292']);
});

teste('lê o COPY: só as colunas pedidas, nulos e escapes', () => {
  const linhas = [];
  const l = m.leitorDoCopy({ 'wcont.contas': { colunas: ['nmconta', 'idconta'], linha: o => linhas.push(o) } });
  for (const t of ['SET x;', 'COPY wcont.contas (idconta, segredo, nmconta) FROM stdin;', '7\tnao\tA\\tB\\\\C', '8\tnao\t\\N', '\\.', 'COPY wdp.outra (a) FROM stdin;', 'zzz', '\\.']) l.linha(t);
  l.fim();
  assert.deepStrictEqual(linhas, [{ nmconta: 'A\tB\\C', idconta: '7' }, { nmconta: null, idconta: '8' }]);
  const cortado = m.leitorDoCopy({});
  cortado.linha('COPY a.b (c) FROM stdin;');
  assert.throws(() => cortado.fim(), /cortado/);
  assert.throws(() => m.leitorDoCopy({ 'a.b': { colunas: ['x'], linha() {} } }).linha('COPY a.b (c) FROM stdin;'), /coluna x/);
});

const conta = (idconta, cdclassinterna, cdchamada, tpconta, nmconta, idplanodecontas = '9') => ({ idconta: String(idconta), idplanodecontas, cdclassinterna, cdchamada: String(cdchamada), tpconta, nmconta });
const perna = (idmovimento, idconta, idcontrapartida, vllancamento, dia, extra = {}) => ({ idmovimento, idlote: 'L', dtlancamento: dia + ' 00:00:00', idlotelancamento: '1', idconta: String(idconta), idcontrapartida: String(idcontrapartida), vllancamento: String(vllancamento), dsdocumento: 'NF 1', ...extra });
const dados = () => ({
  planoDe: new Map([[292, 9]]),
  nomeDe: new Map([[292, 'EMPRESA DE TESTE']]),
  contas: [conta(1, '1', 1, 'S', 'ATIVO'), conta(2, '1.1', 2, 'S', 'DISPONIVEL'), conta(3, '1.1.001', 101, 'A', 'CAIXA '), conta(4, '1.1.002', 102, 'A', 'SOCIO CPF 123.456.789-09'),
    conta(5, '1.1.002', 103, 'A', 'CLASSE REPETIDA'), conta(6, '2', 200, 'A', 'FORNECEDOR'), conta(7, '1', 999, 'A', 'DE OUTRO PLANO', '8')],
  mv: new Map([[292, [
    perna('a', 3, 6, -100.1, '2026-08-31'), perna('b', 6, 3, 100.1, '2026-08-31'),
    perna('c', 3, 6, -50, '2026-09-10'), perna('d', 6, 3, 50, '2026-09-10'),
    // dois lançamentos idênticos no mesmo número do lote
    perna('e', 4, 3, -0.2, '2026-09-11'), perna('f', 3, 4, 0.2, '2026-09-11'), perna('g', 4, 3, -0.2, '2026-09-11'), perna('h', 3, 4, 0.2, '2026-09-11'),
    // composto: cada perna sozinha
    perna('i', 3, 0, -7, '2026-09-12'), perna('j', 6, 0, 7, '2026-09-12', { dsdocumento: null }),
    perna('k', 3, 6, -1, '2026-10-01'), perna('l', 6, 3, 1, '2026-10-01'),
  ]]]),
  lotes: new Map([[292, new Map([['L', '00007']])]]),
});

teste('balancete: saldo anterior, movimento do mês e a sintética somando as de baixo', () => {
  const d = dados();
  const { contas, semConta } = m.balanceteDoMes(m.planoDaEmpresa(d.contas, 9), d.mv.get(292), '2026-09');
  const c = r => contas.find(x => x.reduzida === r);
  assert.deepStrictEqual([c(101).saldoAnterior, c(101).debito, c(101).credito, c(101).saldoAtual], [-100.1, -57, 0.4, -156.7]);
  assert.deepStrictEqual([c(102).debito, c(103).debito], [-0.4, 0]);
  assert.deepStrictEqual([c(1).tipo, c(1).nivel, c(1).saldoAnterior, c(1).debito, c(1).credito], [0, 1, -100.1, -57.4, 0.4]);
  assert.deepStrictEqual(contas.map(x => x.reduzida), [1, 2, 101, 102, 103, 200]);
  assert.strictEqual(semConta, 0);
});

teste('razão: um por lançamento, sem histórico, CPF mascarado, e confere com o balancete', () => {
  const d = dados();
  const [doc] = m.gerarDaEmpresa(d, 292, ['2026-09'], { geradoEm: 'g', origem: 'o' });
  assert.strictEqual(doc.id, '292_2026-09');
  assert.deepStrictEqual(doc.lancamentos.map(l => l.chave), ['c', 'e', 'g', 'i', 'j']);
  const [c, e, , i, j] = doc.lancamentos;
  assert.deepStrictEqual([c.data, c.debito.reduzida, c.credito.reduzida, c.valor, c.lote, c.documento, c.historico], ['2026-09-10', 101, 200, 50, '00007', 'NF 1', 0]);
  assert.strictEqual(e.debito.descricao, 'SOCIO CPF ***.***.***-**');
  assert.deepStrictEqual([i.credito, j.debito, j.documento], [null, null, '']);
  assert.deepStrictEqual([doc.resumo.diferenca, doc.resumo.contasDivergentes, doc.resumo.lancamentos], [0, 0, 5]);
  assert.deepStrictEqual(Object.keys(c).sort(), ['chave', 'credito', 'data', 'debito', 'documento', 'historico', 'lote', 'valor']);
  assert.throws(() => m.gerarDaEmpresa(d, 5, ['2026-09'], {}), /plano de contas/);
});

teste('o razão antigo vira uma soma por conta, e o balancete não muda', () => {
  const d = dados(), plano = m.planoDaEmpresa(d.contas, 9);
  const j = m.juntarRazao('2026-09');
  for (const o of d.mv.get(292)) j.linha(o);
  assert.strictEqual(j.movimentos().length, d.mv.get(292).length - 2 + 2);
  assert.ok(j.movimentos().some(x => x.dtlancamento === '0000-00' && x.vllancamento === -100.1));
  assert.deepStrictEqual(m.balanceteDoMes(plano, j.movimentos(), '2026-09'), m.balanceteDoMes(plano, d.mv.get(292), '2026-09'));
});

teste('conta sem código reduzido, com letra ou repetido sai com o id negativo; o plano grande perde as zeradas', () => {
  const p = m.planoDaEmpresa([conta(10, '1.1', 5, 'A', 'A'), conta(11, '1.2', '', 'A', 'B'), conta(12, '1.3', 'X9', 'A', 'C'), conta(13, '1.4', 5, 'A', 'D'), conta(14, '1.5', 0, 'A', 'E')], 9);
  assert.deepStrictEqual(p.map(c => c.reduzida), [5, -11, -12, -13, -14]);
  const grande = m.planoDaEmpresa(Array.from({ length: 5001 }, (_, i) => conta(i + 1, '1.' + (10000 + i), i + 1, 'A', 'c')), 9);
  assert.strictEqual(m.balanceteDoMes(grande, [{ idconta: '7', dtlancamento: '2026-09-01', vllancamento: '-1' }], '2026-09').contas.length, 1);
});

teste('os meses até o do backup, virando o ano', () => {
  assert.deepStrictEqual(m.mesesAte('2027-01-05', 3), ['2026-11', '2026-12', '2027-01']);
});

teste('as partes respeitam o tamanho e voltam inteiras', () => {
  const itens = Array.from({ length: 50 }, (_, i) => ({ i, t: 'ção'.repeat(10) }));
  const partes = m.emPartes(itens, 300);
  assert.ok(partes.length > 5 && partes.every(p => Buffer.byteLength(p) <= 300));
  assert.deepStrictEqual(partes.flatMap(p => JSON.parse(p)), itens);
  assert.deepStrictEqual(m.emPartes([]), []);
});

function bancoDeMentira() {
  const docs = new Map(), escritas = [];
  const ref = caminho => ({
    get: async () => ({ exists: docs.has(caminho), data: () => docs.get(caminho) }),
    set: async v => { escritas.push('set ' + caminho); docs.set(caminho, v); },
    update: async v => { escritas.push('update ' + caminho); docs.set(caminho, { ...docs.get(caminho), ...v }); },
    delete: async () => { docs.delete(caminho); },
    collection: n => col(caminho + '/' + n),
  });
  const col = caminho => ({
    doc: id => ref(caminho + '/' + id),
    listDocuments: async () => [...docs.keys()].filter(k => k.startsWith(caminho + '/') && !k.slice(caminho.length + 1).includes('/')).map(k => ({ id: k.slice(caminho.length + 1), delete: ref(k).delete })),
  });
  return { docs, escritas, collection: col };
}

teste('gravar: as partes antes do documento; igual não regrava; mudou, as velhas saem', async () => {
  const db = bancoDeMentira();
  const gerar = (d, geradoEm) => m.gerarDaEmpresa(d, 292, ['2026-09'], { geradoEm, origem: 'o' })[0];
  assert.strictEqual(await m.gravarDoc(db, gerar(dados(), '1')), 'gravado');
  assert.strictEqual(db.escritas[db.escritas.length - 1], 'set balancetesAlterdata/292_2026-09');
  const meta = db.docs.get('balancetesAlterdata/292_2026-09');
  assert.deepStrictEqual(meta.partes, { contas: 1, lancamentos: 1 });
  const parte = db.docs.get('balancetesAlterdata/292_2026-09/partes/' + meta.versao + '-contas-000');
  assert.strictEqual(JSON.parse(parte.json).length, 6);
  db.escritas.length = 0;
  assert.strictEqual(await m.gravarDoc(db, gerar(dados(), '2')), 'igual');
  assert.deepStrictEqual(db.escritas, ['update balancetesAlterdata/292_2026-09']);
  const outro = dados();
  outro.mv.get(292)[2].dsdocumento = 'NF 2';
  outro.mv.get(292)[3].dsdocumento = 'NF 2';
  assert.strictEqual(await m.gravarDoc(db, gerar(outro, '3')), 'gravado');
  const partes = [...db.docs.keys()].filter(k => k.includes('/partes/'));
  assert.strictEqual(partes.length, 2);
  assert.ok(partes.every(k => !k.includes(meta.versao)));
});

teste('opções: o padrão é a 292; lista torta é recusada', () => {
  const o = m.opcoes([], __dirname + '/nao-existe');
  assert.deepStrictEqual([o.empresas, o.meses, o.seco], [[292], 12, false]);
  assert.deepStrictEqual(m.opcoes(['--empresas', '292,300,292', '--seco'], __dirname).empresas, [292, 300]);
  assert.throws(() => m.opcoes(['--empresas', '29a'], __dirname), /empresas/);
});

(async () => {
  for (const [nome, f] of testes) {
    try { await f(); console.log('ok    ' + nome); }
    catch (e) { console.log('FALHA ' + nome + ': ' + e.message); process.exitCode = 1; }
  }
})();
