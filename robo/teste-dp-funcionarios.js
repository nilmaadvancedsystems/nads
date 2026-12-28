// Testes dos funcionários do DP pelo backup (dp-funcionarios.js). Rode:  node teste-dp-funcionarios.js
// Sem backup, sem banco e com gente inventada: o pg_restore é trocado por um texto no formato COPY, lido pelo leitor de verdade.
'use strict';
const { criarDpDoBackup, lerPessoas, tabelaDe } = require('./dp-funcionarios');
const { leitorDoCopy } = require('./lcdpr-backup');
const P = require('./gerado/danfse');

let falhas = 0, total = 0;
const igual = (nome, obtido, esperado) => { total++; if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n   obtido:   ' + JSON.stringify(obtido) + '\n   esperado: ' + JSON.stringify(esperado)); } };

const COPY = [
  'COPY wdp.f00309 (idfuncionario, cdchamada, nmfuncionario, nrcpf, dtadmissao, dtdemissao, idfuncao, vlsalariobase) FROM stdin;',
  'x1\t001\tANA TESTE\t123.456.789-09\t2020-03-02 00:00:00\t\\N\tF1\t2500',
  'x2\t002\tBETO TESTE\t98765432100\t2019-01-10 00:00:00\t2026-11-05 00:00:00\tF2\t1800',
  '\\.',
  'COPY wdp.funcoesb (idfuncao, nmfuncao) FROM stdin;', 'F1\tAUXILIAR DE PRODUÇÃO', '\\.',
  'COPY wdp.r00309 (tpprocesso, dtinicial, tpevento, stpagamento, vlevento, idevento) FROM stdin;',
  // os totais de verdade da FITO (sem ninguém), para a conta bater com a guia: 11/2026 e o 13º e as férias de 12/2026
  ...[['M', 11, 'A', 'A', 135.08, 'sf'], ['M', 11, 'A', 'A', 4.85, 'ar'], ['M', 11, 'A', 'A', 20186.96, 'sb'], ['M', 11, 'A', 'N', 1614.95, 'fg'], ['M', 11, 'D', 'A', 3086.66, 'va'], ['M', 11, 'D', 'A', 1573.62, 'in'],
    ['M', 11, 'D', 'A', 4.99, 'ar'], ['M', 11, 'D', 'A', 708.62, 'em'], ['1', 11, 'A', 'A', 2.52, 'ar'], ['1', 11, 'A', 'A', 8918.48, 'p1'], ['1', 11, 'A', 'N', 713.46, 'f1'],
    ['2', 12, 'A', 'A', 17836.96, 'p2'], ['2', 12, 'D', 'A', 8921, 'd1'], ['F', 12, 'A', 'A', 5091.89, 'fe']]
    .map(([p, m, t, s, v, e]) => [p, '2026-' + m + '-01 00:00:00', t, s, v, e].join('\t')),
  'M\t2024-01-01 00:00:00\tA\tA\t999\tsb', '\\.',
  'COPY wdp.evento (idevento, nmevento) FROM stdin;', 'sf\tSalario Familia', 'ar\tArredondamento', 'sb\tSalario Base', 'fg\tFGTS em Folha', 'va\tDesconto de Vales Avulsos', 'in\tINSS Folha', 'em\tEmpréstimo (Crédito Trabalhador)',
  'p1\t1a. Parcela Décimo Terceiro Salário', 'f1\tFGTS 13º Salário (Adiantamento)', 'p2\t2a. Parcela Décimo Terceiro Salário', 'd1\tDesc. 1a. Parcela Décimo Terceiro', 'fe\tFérias', '\\.',
];
const indice = async (_, __, querem) => [...querem].filter(t => t !== tabelaDe(500));
const tirar = async ({ querem }) => { const l = leitorDoCopy(querem); COPY.forEach(x => l.linha(x)); l.fim(); };

(async () => {
  const logs = [];
  const log = (...m) => logs.push(m.join(' '));
  const lido = await lerPessoas({ pgRestore: 'x', arquivo: 'y', codigos: [309, 500], log, indice, tirar, hoje: new Date(2026, 11, 28) });
  const r = lido.pessoas;
  igual('as pessoas da empresa, com a função e sem o salário', r.get(309), [
    { cpf: '12345678909', nome: 'ANA TESTE', matricula: '001', cargo: 'AUXILIAR DE PRODUÇÃO', admissao: '2020-03-02', demissao: '' },
    { cpf: '98765432100', nome: 'BETO TESTE', matricula: '002', cargo: '', admissao: '2019-01-10', demissao: '2026-11-05' },
  ]);
  igual('a empresa sem DP fica com a lista vazia', r.get(500), []);
  const F = require('./dp-folha');
  const novembro = { competencia: '2026-11', base: 29105.44, fgts: 2328.41, funcionarios: 1, proventos: 29247.89, descontos: 5373.89, liquido: 23874, inss: 1573.62, irrf: 0, holerites: 1 };
  igual('a folha de novembro: o FGTS da guia; dezembro sem a folha calculada e 2024 não entram', lido.folha.get(309), [novembro]);
  igual('a empresa sem folha', lido.folha.get(500), []);
  const dez = F.mesesDaFolha([['M', 'A', 1000, 'sb'], ['M', 'A', 300, 'fe'], ['F', 'A', 300, 'fe'], ['2', 'A', 1000, 'p2'], ['2', 'D', 500, 'd1']].map(([processo, tipo, valor, evento]) => ({ mes: '2026-12', processo, tipo, pagamento: 'A', evento, valor, linhas: 1 })),
    new Map([['sb', 'Salario Base'], ['fe', 'Férias'], ['p2', '2a. Parcela'], ['d1', 'Desc. 1a. Parcela Décimo Terceiro']]));
  igual('as férias contam uma vez e o 13º desconta a 1ª parcela', [dez[0].base, dez[0].descontos, dez[0].liquido], [1800, 0, 1800]);
  igual('duas empresas somam', F.juntarFolhas([[novembro], [novembro]]).map(m => [m.base, m.funcionarios]), [[58210.88, 2]]);
  igual('no histórico vale a folha mais completa', F.comAFolhaDoDp([{ competencia: '2026-10', base: 9, fgts: 1, funcionarios: 1 }, { competencia: '2026-11', base: 0, fgts: 3037.03, funcionarios: 0 }], [{ ...novembro, competencia: '2026-10', base: 5 }, novembro]).map(m => [m.competencia, m.base, m.fgts, m.fonte || '']),
    [['2026-10', 9, 1, ''], ['2026-11', 29105.44, 2328.41, 'dp']]);
  const semEventos = async ({ querem }) => { const l = leitorDoCopy(querem); COPY.map(x => x.replace('nmevento)', 'outro)').replace('vlevento, idevento)', 'mudou, idevento)')).forEach(x => l.linha(x)); l.fim(); };
  const meio = await lerPessoas({ pgRestore: 'x', arquivo: 'y', codigos: [309], log: () => {}, indice, tirar: semEventos, hoje: new Date(2026, 11, 28) });
  igual('se a folha mudar de formato, as pessoas continuam', [meio.pessoas.get(309).length, meio.folha.get(309)], [2, []]);
  igual('sem as tabelas, dá erro', await lerPessoas({ codigos: [309], log, indice: async () => [], tirar }).catch(e => e.message), 'o backup não tem as tabelas do DP');

  // o RH: as guias por baixo, o DP por cima
  const guia = { numero: 'A', competencia: '2026-11', trabalhadores: [{ nome: 'BETO TESTE', cpf: '98765432100', matricula: '2', base: 1800 }] };
  const reg = P.registroComODp(P.registroDasGuias([guia]), r.get(309), '2026-12-28');
  igual('ativo e quem saiu, pelo DP', reg.funcionarios.map(f => [f.nome, f.ativo, f.ultimo, f.fonte || '']), [['ANA TESTE', true, '2026-12', 'dp'], ['BETO TESTE', false, '2026-11', '']]);
  igual('o CPF sai mascarado e inteiro não aparece', /12345678909|123\.456\.789-09/.test(JSON.stringify(reg)), false);
  require('./area-cliente-regras').conferirListaBranca('pessoal', { ...reg, historico: F.comAFolhaDoDp([], [novembro]), atualizadoEm: 'x' });

  let nome = 'b1', vezes = 0, quebra = false;
  const dp = criarDpDoBackup({ log, pasta: 'p', pgRestore: 'x', existe: () => true, achar: () => ({ nome, dia: '2026-12-28', caminho: 'c' }), ler: async () => { vezes++; if (quebra) throw new Error('cortado'); return lido; } });
  igual('antes de ler, avisa que está lendo', dp.pessoas([309]), { lendo: true });
  igual('a primeira leitura muda', await dp.atualizar([309, 500]), true);
  igual('o mesmo backup não é lido de novo', [await dp.atualizar([309]), vezes], [false, 1]);
  igual('a empresa que não está no que foi lido', dp.pessoas([777]), {});
  nome = 'b2'; quebra = true;
  igual('backup novo com erro: segue com o que tinha', [await dp.atualizar([309]), dp.pessoas([309]).lista.length], [false, 2]);
  igual('a folha vai junto', dp.pessoas([309]).folha, [novembro]);
  const semPasta = criarDpDoBackup({ log, pasta: 'p', pgRestore: 'x', existe: () => false });
  igual('sem o backup nesta máquina, não lê nem espera', [semPasta.pessoas([309]), await semPasta.atualizar([309])], [{}, false]);
  const torto = criarDpDoBackup({ log, pasta: 'p', pgRestore: 'x', existe: () => true, achar: () => { throw new Error('nada'); } });
  igual('a primeira leitura que falha libera os links', [await torto.atualizar([309]), torto.pessoas([309])], [true, {}]);
  igual('o log não leva nome nem CPF', /TESTE|123456/.test(logs.join('\n')), false);

  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : total + ' testes, todos passaram');
  process.exitCode = falhas ? 1 : 0;
})();
