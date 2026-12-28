// O teste do LCDPR tirado do backup do Alterdata (lcdpr-backup.js): node robo/teste-lcdpr-backup.js
// Tudo fictício (empresas, contas, CNPJs e valores).
'use strict';
const assert = require('assert');
const { escolherBackup, selecionarDoIndice, leitorDoCopy, lancamentosDoLcdpr, porAno, montarAno, opcoes, semCpf, T } = require('./lcdpr-backup');

// ---------- o índice e o COPY ----------
const indice = [
  '4001; 0 0 TABLE DATA wcont livro_caixa_produtor_rural_movimento postgres',
  '4002; 0 0 TABLE DATA wcont livro_caixa_produtor_rural_imovel postgres',
  '4003; 0 0 TABLE DATA wcont livro_caixa_produtor_rural_conta postgres',
  '4004; 0 0 TABLE DATA wcont contas postgres',
  '4005; 0 0 TABLE DATA wcont empcont postgres',
  '4006; 0 0 TABLE DATA wcont mv00062 postgres',
  '4007; 0 0 TABLE DATA wcont mv00063 postgres',
  '4008; 0 0 TABLE DATA wcont livro_caixa_produtor_rural_terceiro postgres',
].join('\n');
const sel = selecionarDoIndice(indice, [62]);
assert.deepStrictEqual(sel.faltam, []);
assert.strictEqual(sel.linhas.length, 6, 'só as tabelas pedidas (nem a dos terceiros, nem o razão de outra empresa)');
assert.ok(!sel.linhas.some(l => /terceiro|mv00063/.test(l)));
assert.deepStrictEqual(selecionarDoIndice(indice.split('\n').slice(1).join('\n'), [62]).faltam, [T.movimento]);

const lidas = [];
const leitor = leitorDoCopy({ 'wcont.livro_caixa_produtor_rural_conta': { colunas: ['contas_idconta', 'tipo_lancamento'], linha: o => lidas.push(o) } });
for (const l of ['COPY wcont.livro_caixa_produtor_rural_conta (id, contas_idconta, tipo_lancamento) FROM stdin;', '1\t875\t2', '2\t224\t\\N', '\\.', 'COPY wcont.outra (a) FROM stdin;', 'x', '\\.']) leitor.linha(l);
leitor.fim();
assert.deepStrictEqual(lidas, [{ contas_idconta: '875', tipo_lancamento: '2' }, { contas_idconta: '224', tipo_lancamento: null }]);
assert.throws(() => leitorDoCopy({ 'wcont.x': { colunas: ['falta'], linha() {} } }).linha('COPY wcont.x (a, b) FROM stdin;'), /não tem a coluna falta/);

// ---------- o backup mais novo ----------
const agora = new Date(2026, 11, 3, 8, 0, 0).getTime();
const b = escolherBackup([
  { nome: 'ALTERDATA_PACK[2026.12.02.00.10.00].postgres.bcir', mtimeMs: agora - 864e5, tamanho: 10 },
  { nome: 'ALTERDATA_PACK[2026.12.03.00.10.00].postgres.bcir', mtimeMs: agora - 60e3, tamanho: 10 }, // ainda copiando
  { nome: 'outro.txt', mtimeMs: 0, tamanho: 10 },
], agora);
assert.strictEqual(b.dia, '2026-12-02');

// ---------- o LCDPR: o movimento junto com o razão ----------
const CNPJ = '11222333000181';
const contas = new Map([['875', { codigo: '875', nome: 'Maquinas Equip. Conservacao e Reparos' }], ['35', { codigo: '35', nome: 'Caixa' }], ['224', { codigo: '224', nome: 'Venda de Cafe' }], ['49', { codigo: '49', nome: 'Banco do Brasil' }]]);
const mov = (doc, o = {}) => ({ livro_caixa_produtor_rural_id: '62', livro_caixa_produtor_rural_imovel_id: '7', cpf_cnpj: CNPJ, tipo_documento: '1', iddocumento_lancamento_contabil: doc, tipo_lancamento: '2', nao_considerar_lcto_na_lcdpr: 'f', ...o });
const raz = (doc, idconta, idcontrapartida, valor, o = {}) => ({ iddocumento: doc, dtlancamento: '2025-03-10', idconta, idcontrapartida, vllancamento: String(valor), dshistorico: 'Pelo serviço de peças conf nota fiscal nº 10 PECAS FICTICIAS LTDA', dsdocumento: '10', ...o });
const dados = {
  movimentos: [
    mov('100'),
    mov('101', { cpf_cnpj: '12345678909', tipo_lancamento: '1', iddocumento_lancamento_contabil: '101' }), // a venda para pessoa física
    mov('102', { nao_considerar_lcto_na_lcdpr: 't' }),
    mov('103'), // não está no razão (apagado)
    mov('104'), // só partidas fora do LCDPR
    mov('100'), // o mesmo documento de novo
    mov('105', { livro_caixa_produtor_rural_id: '226' }), // outra empresa
    mov('106'), // duas partidas do LCDPR no mesmo documento
  ],
  razao: [
    raz('100', '875', '35', -630.5), raz('100', '35', '875', 630.5),
    raz('101', '224', '49', 1200, { dtlancamento: '2024-12-31', dshistorico: 'Venda de café a JOSE FICTICIO CPF 123.456.789-09', dsdocumento: '' }),
    raz('102', '875', '35', -10),
    raz('104', '35', '49', -50),
    raz('106', '875', '35', -100, { dtlancamento: '2025-04-01' }), raz('106', '224', '35', 40, { dtlancamento: '2025-04-01' }),
  ],
  contas,
  imoveis: new Map([['7', '001']]),
  doLcdpr: new Map([['875', '2'], ['224', '1']]),
};
const r = lancamentosDoLcdpr(62, dados);
assert.strictEqual(r.ignorados, 1);
assert.strictEqual(r.semRazao, 1);
assert.strictEqual(r.foraDoLcdpr, 1);
assert.strictEqual(r.lancamentos.length, 4, 'o 100 uma vez só, o 101 e as duas partidas do 106');
const [venda, pecas] = r.lancamentos;
assert.deepStrictEqual(pecas, {
  data: '2025-03-10', conta: '875', contaNome: 'Maquinas Equip. Conservacao e Reparos', contrapartida: '35', contrapartidaNome: 'Caixa', valor: 630.5,
  historico: 'Pelo serviço de peças conf nota fiscal nº 10 PECAS FICTICIAS LTDA', documento: '10', imovel: '001', tipoLanc: '2', tipoDoc: '1', cnpj: CNPJ,
});
assert.strictEqual(venda.data, '2024-12-31', 'do mais antigo ao mais novo');
assert.strictEqual(venda.cnpj, '', 'o CPF do participante não é gravado');
assert.ok(!venda.historico.includes('123.456.789-09') && venda.historico.includes('***.***.***-**'), 'o CPF do histórico sai mascarado');
assert.deepStrictEqual(r.lancamentos.slice(2).map(l => [l.conta, l.valor]), [['875', 100], ['224', 40]]);

// o CPF mascarado; o CNPJ, a nota e a data ficam
assert.strictEqual(semCpf('NF 2023000190 - 03.913.793/0001-28 - 11222333000181 - 12345678909 - 01/02/2025'), 'NF 2023000190 - 03.913.793/0001-28 - 11222333000181 - ***.***.***-** - 01/02/2025');

// ---------- por ano e o documento ----------
const anos = porAno(r.lancamentos);
assert.deepStrictEqual([...anos.keys()], ['2024', '2025']);
const doc = montarAno(62, '2025', anos.get('2025'), { geradoEm: '2026-12-03T06:00:00.000Z', origem: 'ALTERDATA_PACK[2026.12.02.00.10.00].postgres.bcir' });
assert.strictEqual(doc.id, '2025');
assert.strictEqual(doc.dados.quantos, 3);
assert.strictEqual(doc.dados.total, 770.5);
assert.deepStrictEqual(JSON.parse(doc.dados.json), anos.get('2025'));
assert.strictEqual(montarAno(62, '2025', anos.get('2025'), { geradoEm: 'outro', origem: 'outro' }).dados.versao, doc.dados.versao, 'a versão é só dos lançamentos');
assert.throws(() => montarAno(62, '2025', Array.from({ length: 4000 }, () => pecas), { geradoEm: '', origem: '' }), /lançamentos demais/);

// ---------- as opções ----------
const o = opcoes(['--empresas', '62,226', '--seco'], __dirname);
assert.deepStrictEqual(o.empresas, [62, 226]);
assert.strictEqual(o.seco, true);
assert.throws(() => opcoes(['--empresas', 'x'], __dirname), /empresas inválida/);

// CPF escrito no texto continua mascarado e o CNPJ com letras fica
assert.strictEqual(semCpf('12ABC34501DE35'), '12ABC34501DE35');

console.log('teste-lcdpr-backup: ok');
