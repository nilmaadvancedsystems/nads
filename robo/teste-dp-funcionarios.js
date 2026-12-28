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
  'COPY wdp.funcoesr (codigo, outra) FROM stdin;', '1\t2', '\\.',
];
const indice = async (_, __, querem) => [...querem].filter(t => t !== tabelaDe(500));
const tirar = async ({ querem }) => { const l = leitorDoCopy(querem); COPY.forEach(x => l.linha(x)); l.fim(); };

(async () => {
  const logs = [];
  const log = (...m) => logs.push(m.join(' '));
  const r = await lerPessoas({ pgRestore: 'x', arquivo: 'y', codigos: [309, 500], log, indice, tirar });
  igual('as pessoas da empresa, com a função e sem o salário', r.get(309), [
    { cpf: '12345678909', nome: 'ANA TESTE', matricula: '001', cargo: 'AUXILIAR DE PRODUÇÃO', admissao: '2020-03-02', demissao: '' },
    { cpf: '98765432100', nome: 'BETO TESTE', matricula: '002', cargo: '', admissao: '2019-01-10', demissao: '2026-11-05' },
  ]);
  igual('a empresa sem DP fica com a lista vazia', r.get(500), []);
  igual('a tabela que ele não conhece só vai ao log pelos nomes das colunas', logs.length === 1 && /funcoesr \(colunas: codigo, outra\)/.test(logs[0]), true);
  igual('sem as tabelas, dá erro', await lerPessoas({ codigos: [309], log, indice: async () => [], tirar }).catch(e => e.message), 'o backup não tem as tabelas do DP');

  // o RH: as guias por baixo, o DP por cima
  const guia = { numero: 'A', competencia: '2026-11', trabalhadores: [{ nome: 'BETO TESTE', cpf: '98765432100', matricula: '2', base: 1800 }] };
  const reg = P.registroComODp(P.registroDasGuias([guia]), r.get(309), '2026-12-28');
  igual('ativo e quem saiu, pelo DP', reg.funcionarios.map(f => [f.nome, f.ativo, f.ultimo, f.fonte || '']), [['ANA TESTE', true, '2026-12', 'dp'], ['BETO TESTE', false, '2026-11', '']]);
  igual('o CPF sai mascarado e inteiro não aparece', /12345678909|123\.456\.789-09/.test(JSON.stringify(reg)), false);
  require('./area-cliente-regras').conferirListaBranca('pessoal', { ...reg, historico: [], atualizadoEm: 'x' });

  let nome = 'b1', vezes = 0, quebra = false;
  const dp = criarDpDoBackup({ log, pasta: 'p', pgRestore: 'x', existe: () => true, achar: () => ({ nome, dia: '2026-12-28', caminho: 'c' }), ler: async () => { vezes++; if (quebra) throw new Error('cortado'); return r; } });
  igual('antes de ler, avisa que está lendo', dp.pessoas([309]), { lendo: true });
  igual('a primeira leitura muda', await dp.atualizar([309, 500]), true);
  igual('o mesmo backup não é lido de novo', [await dp.atualizar([309]), vezes], [false, 1]);
  igual('a empresa que não está no que foi lido', dp.pessoas([777]), {});
  nome = 'b2'; quebra = true;
  igual('backup novo com erro: segue com o que tinha', [await dp.atualizar([309]), dp.pessoas([309]).lista.length], [false, 2]);
  const semPasta = criarDpDoBackup({ log, pasta: 'p', pgRestore: 'x', existe: () => false });
  igual('sem o backup nesta máquina, não lê nem espera', [semPasta.pessoas([309]), await semPasta.atualizar([309])], [{}, false]);
  const torto = criarDpDoBackup({ log, pasta: 'p', pgRestore: 'x', existe: () => true, achar: () => { throw new Error('nada'); } });
  igual('a primeira leitura que falha libera os links', [await torto.atualizar([309]), torto.pessoas([309])], [true, {}]);
  igual('o log não leva nome nem CPF', /TESTE|123456/.test(logs.join('\n')), false);

  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : total + ' testes, todos passaram');
  process.exitCode = falhas ? 1 : 0;
})();
