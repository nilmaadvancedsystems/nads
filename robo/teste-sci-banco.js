// Testes das funções puras do leitor do banco do SCI (sci-banco.js): o parse da saída do isql, o SQL montado, os dias do
// mês e os pedaços. Não toca no Firebird nem no Firestore (o banco de verdade só existe no NILMA-SERVER).
// Rode antes de publicar:  node teste-sci-banco.js
const s = require('./sci-banco');
const N = s.SENT;

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
function certo(nome, cond) { total++; if (!cond) { falhas++; console.log('FALHOU  ' + nome); } }

// ---------- os dias do mês ----------
igual('agosto', s.diasDoMes('2026-08'), ['2026-08-01', '2026-08-31']);
igual('fevereiro não bissexto', s.diasDoMes('2026-02'), ['2026-02-01', '2026-02-28']);
igual('fevereiro bissexto', s.diasDoMes('2024-02'), ['2024-02-01', '2024-02-29']);
igual('dezembro', s.diasDoMes('2026-12'), ['2026-12-01', '2026-12-31']);

// ---------- os números do isql ----------
igual('positivo', s.numero('1234.56'), 1234.56);
igual('negativo', s.numero('-12.00'), -12);
igual('com espaços', s.numero('   7.00  '), 7);
igual('vazio', s.numero(''), 0);
igual('nulo', s.numero('<null>'), 0);
igual('lixo', s.numero('abc'), 0);

// ---------- as células ----------
igual('linha com a sentinela', s.celulas('a' + N + 'b' + N + 'c'), ['a', 'b', 'c']);
igual('linha sem a sentinela', s.celulas('Statement failed, SQLSTATE = 42000'), null);
igual('apara cada célula', s.celulas('  66 ' + N + ' CAIXA '), ['66', 'CAIXA']);

// ---------- a empresa ----------
igual('empresa pelo CNPJ', s.parseEmpresa(['Database: ...', '66' + N + 'EMPRESA TESTE LTDA' + N + '90113', '']),
  { bdcodemp: 66, nome: 'EMPRESA TESTE LTDA', plano: 90113 });
igual('empresa sem nome (ref faltando)', s.parseEmpresa(['70' + N + '' + N + '0']), { bdcodemp: 70, nome: '', plano: 0 });
igual('nenhuma empresa', s.parseEmpresa(['', 'Statement failed']), null);

// ---------- o balancete ----------
const linhasBal = [
  'alguma mensagem do isql sem sentinela',
  '101' + N + '01.1.1.01.001' + N + 'CAIXA' + N + '1' + N + '5' + N + '0' + N + '1000.00' + N + '500.00' + N + '200.00' + N + '1300.00',
  '201' + N + '01.2.1.01.001' + N + 'FORNECEDORES' + N + '1' + N + '5' + N + '1' + N + '-800.00' + N + '200.00' + N + '500.00' + N + '-1100.00',
  '',
];
const bal = s.parseBalancete(linhasBal);
igual('duas contas no balancete', bal.length, 2);
igual('a conta analítica do caixa', bal[0], { reduzida: 101, classificador: '01.1.1.01.001', descricao: 'CAIXA', tipo: 1, nivel: 5, inverteSinal: 0, saldoAnterior: 1000, debito: 500, credito: 200, saldoAtual: 1300 });
igual('inverteSinal lido da conta de fornecedores', bal[1].inverteSinal, 1);
igual('saldo credor negativo preservado', bal[1].saldoAtual, -1100);

// ---------- o razão ----------
const linhasRaz = [
  '66001' + N + '2026-08-05' + N + '101' + N + '01.1.1.01.001' + N + 'CAIXA' + N + '201' + N + '01.2.1.01.001' + N + 'FORNECEDORES' + N + '300.00' + N + 'M66ABC' + N + 'NF123' + N + '5',
  // uma partida de um lado só (sem crédito): a contrapartida é null
  '66002' + N + '2026-08-06' + N + '101' + N + '01.1.1.01.001' + N + 'CAIXA' + N + '0' + N + '' + N + '' + N + '50.00' + N + 'M66ABC' + N + '' + N + '0',
];
const raz = s.parseRazao(linhasRaz);
igual('dois lançamentos', raz.length, 2);
igual('o lançamento com os dois lados', raz[0], {
  chave: '66001', data: '2026-08-05',
  debito: { reduzida: 101, classificador: '01.1.1.01.001', descricao: 'CAIXA' },
  credito: { reduzida: 201, classificador: '01.2.1.01.001', descricao: 'FORNECEDORES' },
  valor: 300, lote: 'M66ABC', documento: 'NF123', historico: 5,
});
igual('o lançamento de um lado só tem crédito null', raz[1].credito, null);

// ---------- o SQL montado ----------
const sqlBal = s.sqlBalancete(66, '2026-08');
certo('o balancete usa o período do mês', sqlBal.includes("DATE '2026-08-01'") && sqlBal.includes("DATE '2026-08-31'"));
certo('o balancete filtra a empresa', sqlBal.includes('m.BDCODEMP=66'));
certo('o balancete lê os lançamentos e o plano', sqlBal.includes('VSUC_EMPRESAS_TLAN') && sqlBal.includes('PLANOS_TPLA'));
certo('o balancete não escreve no banco', !/\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER)\b/i.test(sqlBal));

const sqlBalPer = s.sqlBalancetePeriodo(66, '2026-02-01', '2026-10-31');
certo('o balancete de período usa o de..até dados', sqlBalPer.includes("DATE '2026-02-01'") && sqlBalPer.includes("DATE '2026-10-31'"));
certo('o balancete de período filtra a empresa', sqlBalPer.includes('m.BDCODEMP=66'));
certo('o balancete mensal é o período do mês', s.sqlBalancete(66, '2026-08') === s.sqlBalancetePeriodo(66, '2026-08-01', '2026-08-31'));

const sqlRaz = s.sqlRazao(66, '2026-08');
certo('o razão filtra a empresa e o período', sqlRaz.includes('t.BDCODEMP=66') && sqlRaz.includes("DATE '2026-08-01'"));
certo('o razão NÃO traz BDCOMPL (LGPD)', !/BDCOMPL/i.test(sqlRaz));
certo('o razão não escreve no banco', !/\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER)\b/i.test(sqlRaz));

const sqlEmp = s.sqlEmpresaPorCnpj('12.345.678/0001-90');
certo('a empresa busca pelo CNPJ só com dígitos', sqlEmp.includes("'12345678000190'"));
certo('a empresa tira a pontuação do CNPJ do banco', sqlEmp.includes("REPLACE(REPLACE(REPLACE(REPLACE(e.BDCNPJEMP"));
certo('a empresa pega o nome atual (maior BDREFEMP)', sqlEmp.includes('MAX(x.BDREFEMP)'));
certo('a empresa por código filtra o BDCODEMP', s.sqlEmpresaPorCodigo(66).includes('e.BDCODEMP=66'));

// ---------- os argumentos do isql (usuário/senha opcionais) ----------
igual('sem usuário: embutido (SYSDBA de confiança), sem -user/-password', s.argsDoIsql('x.sdb', '', ''), ['-q', '-b', '-ch', 'UTF8', '-m', '-m2', 'x.sdb']);
igual('com usuário, sem senha', s.argsDoIsql('x.sdb', 'NADS_LEITOR', ''), ['-q', '-b', '-ch', 'UTF8', '-m', '-m2', '-user', 'NADS_LEITOR', 'x.sdb']);
igual('com usuário e senha (o banco por último)', s.argsDoIsql('x.sdb', 'NADS_LEITOR', 'segredo'), ['-q', '-b', '-ch', 'UTF8', '-m', '-m2', '-user', 'NADS_LEITOR', '-password', 'segredo', 'x.sdb']);
certo('a senha só entra quando existe (nunca vazia nos argumentos)', !s.argsDoIsql('x.sdb', 'NADS_LEITOR', '').includes('-password'));
certo('é só leitura (-b para na primeira falha)', s.argsDoIsql('x.sdb', '', '').includes('-b'));

// ---------- a decisão de copiar a cópia do SCI ----------
const fonte = { existe: true, tamanho: 2477948928, mtime: 1000 };
certo('copia na primeira vez (nossa cópia não existe)', s.precisaCopiar({ existe: false, tamanho: 0, mtime: 0 }, fonte) === true);
certo('copia quando a fonte é mais nova', s.precisaCopiar({ existe: true, tamanho: 2477948928, mtime: 500 }, fonte) === true);
certo('copia quando o tamanho difere', s.precisaCopiar({ existe: true, tamanho: 10, mtime: 2000 }, fonte) === true);
certo('NÃO copia quando a nossa cópia está em dia', s.precisaCopiar({ existe: true, tamanho: 2477948928, mtime: 1000 }, fonte) === false);
certo('NÃO copia sem fonte', s.precisaCopiar({ existe: false }, { existe: false }) === false);
certo('estável: dois retratos iguais', s.estavel(fonte, { existe: true, tamanho: 2477948928, mtime: 1000 }) === true);
certo('instável: tamanho mudou (ainda restaurando)', s.estavel(fonte, { existe: true, tamanho: 2477000000, mtime: 1000 }) === false);
certo('instável: vazio não conta', s.estavel({ existe: true, tamanho: 0, mtime: 1 }, { existe: true, tamanho: 0, mtime: 1 }) === false);

// ---------- os pedaços ----------
igual('texto curto: um pedaço', s.emPedacos('abc').length, 1);
const grande = 'x'.repeat(700 * 1000 * 2 + 5);
igual('texto grande: três pedaços', s.emPedacos(grande).length, 3);
igual('os pedaços remontam o texto', s.emPedacos(grande).join(''), grande);

// ---------- o CNPJ com letras (28/12/2026) ----------
certo('o SQL leva o CNPJ com letras inteiro', s.sqlEmpresaPorCnpj('12.ABC.345/01DE-35').includes("= '12ABC34501DE35';"));
certo('o numérico continua só com os números', s.sqlEmpresaPorCnpj('11.222.333/0001-81').includes("= '11222333000181';"));

// ---------- fim ----------
console.log('\n' + (total - falhas) + '/' + total + ' ok' + (falhas ? ' — ' + falhas + ' FALHOU' : ''));
process.exit(falhas ? 1 : 0);
