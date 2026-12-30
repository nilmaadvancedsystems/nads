'use strict';
// As travas do Vitor (travas-do-vitor.js): node robo/teste-travas-do-vitor.js
const assert = require('assert');
const { trava } = require('./travas-do-vitor');
const o = { anoMinimo: 2026 };
const rz = mais => ({ tipo: 'razaoConta', conta: '10509', competencia: '2026-01', ate: '2026-11', ...mais });

// 1. só leitura passa, até em 2025 e até na conta intocável
assert.equal(trava(rz({ competencia: '2025-01', ate: '2025-12' }), 429, o), '');
assert.equal(trava(rz({ conta: '90508', soConsultar: true }), 429, o), '');
assert.equal(trava(rz({ competencia: '2025-12', lancamento: { acao: 'explorar' } }), 429, o), '');
assert.equal(trava({ tipo: 'balanceteDinamico', competencia: '2025-01', ate: '2025-12' }, 429, o), '');
assert.equal(trava({ tipo: 'importar', lote: 'Creditor 11/2025' }, 292, o), '');

// 2. gravar antes do ano mínimo: pelo período, pela data do lançamento ou de um item
assert.match(trava(rz({ competencia: '2025-12', lancamento: { acao: 'conciliar' }, pesquisa: 'x' }), 49, o), /mexe em 2025/);
assert.match(trava(rz({ lancamento: { acao: 'excluir', data: '31/12/2025', valor: '1,00', debito: '1', credito: '2' } }), 49, o), /mexe em 2025/);
assert.match(trava(rz({ lancamento: { acao: 'excluirVarios', itens: [{ data: '02/01/2026' }, { data: '30/12/2025' }] } }), 49, o), /mexe em 2025/);
assert.match(trava(rz({ lancamento: { acao: 'editar', itens: [{ data: '02/01/2026', dataNova: '31/12/2025' }] } }), 49, o), /mexe em 2025/);
assert.match(trava(rz({ competencia: '2025-01', ate: '2025-12', contrapartida: '32007' }), 363, o), /mexe em 2025/);
assert.match(trava({ tipo: 'substituirContas', de: '1', para: '2', competencia: '2025-01', ate: '2026-12' }, 49, o), /mexe em 2025/);
assert.equal(trava(rz({ lancamento: { acao: 'conciliar' }, pesquisa: 'x' }), 49, o), '');
assert.equal(trava(rz({ competencia: '2027-01', ate: '2027-01', lancamento: { acao: 'excluirVarios', valor: '3' } }), 49, o), '');

// 3. a conta intocável da empresa: consultada, num lado do lançamento, num item ou na substituição; em outra empresa, passa
assert.match(trava(rz({ conta: '90508', lancamento: { acao: 'conciliar' }, pesquisa: 'x' }), 429, o), /PREFEITURA \(90508\)/);
assert.match(trava(rz({ lancamento: { acao: 'editarDebito', valor: '1,00', debitoAntes: '10101', debito: '90508' } }), 429, o), /PREFEITURA/);
assert.match(trava(rz({ lancamento: { acao: 'excluirVarios', itens: [{ data: '02/01/2026', debito: '10509', credito: '90508' }] } }), 429, o), /PREFEITURA/);
assert.match(trava({ tipo: 'substituirContas', de: '90508', para: '2', competencia: '2026-01', ate: '2026-12' }, 429, o), /PREFEITURA/);
assert.equal(trava(rz({ conta: '90508', lancamento: { acao: 'conciliar' }, pesquisa: 'x' }), 49, o), '');

// 4. o F7 de 2025 que ele liberou na 389 (30/12/2026): só a marca, linha a linha, só nas linhas da lista e somando zero
const linha = (data, lado, valor, mais) => ({ data, lado, valor, linha: 1, status: 'Não conciliado', ...mais });
const f7 = (conta, itens, mais) => rz({ conta, competencia: '2025-10', ate: '2026-03', lancamento: { acao: 'conciliar', itens }, ...mais });
const AJC = [linha('02/12/2025', 'C', '5.866,34'), linha('20/12/2025', 'D', '3.315,74'), linha('20/01/2026', 'D', '2.550,60')];
const BRW = [linha('21/11/2025', 'C', '1.343,68'), linha('21/11/2025', 'C', '1.784,58'), linha('08/12/2025', 'D', '950,30'), linha('23/12/2025', 'D', '544,49'),
  linha('05/01/2026', 'D', '544,49'), linha('02/02/2026', 'D', '544,49'), linha('06/02/2026', 'D', '544,49')];
const TEC = [linha('29/12/2025', 'C', '1.221,45'), linha('29/01/2026', 'D', '610,73'), linha('16/03/2026', 'D', '610,72')];
const FUJ = [linha('20/10/2025', 'C', '1.677,00'), linha('14/11/2025', 'D', '419,25'), linha('18/12/2025', 'D', '419,25'), linha('13/01/2026', 'D', '419,25'), linha('18/02/2026', 'D', '419,25')];
for (const [conta, itens] of [['410839', AJC], ['23537', BRW], ['32123', TEC], ['21719', FUJ]]) assert.equal(trava(f7(conta, itens), 389, o), '', conta);
assert.match(trava(f7('410839', AJC), 309, o), /mexe em 2025/, 'outra empresa');
assert.match(trava(f7('26636', AJC), 389, o), /mexe em 2025/, 'outra conta');
assert.match(trava(f7('410839', AJC.slice(0, 2)), 389, o), /mexe em 2025/, 'sem somar zero');
assert.match(trava(f7('410839', [linha('01/12/2025', 'C', '10,00'), linha('20/01/2026', 'D', '10,00')]), 389, o), /mexe em 2025/, 'linha fora da lista');
assert.match(trava(f7('21719', [linha('14/11/2025', 'D', '419,25'), linha('14/11/2025', 'D', '419,25'), linha('18/02/2026', 'C', '838,50')]), 389, o), /mexe em 2025/, 'a mesma linha duas vezes');
assert.match(trava(f7('410839', AJC.map(({ linha: _, ...x }) => x)), 389, o), /mexe em 2025/, 'o F7 em bloco');
assert.match(trava(f7('410839', AJC, { contrapartida: '10101' }), 389, o), /mexe em 2025/, 'com troca de conta');
assert.match(trava(f7('410839', AJC, { lancamento: { acao: 'conciliar', historico: 'refazerF7', itens: AJC, conciliadas: AJC } }), 389, o), /mexe em 2025/, 'refazer o F7');
for (const acao of ['excluir', 'excluirVarios', 'editar', 'inserir', 'trocarVarios']) assert.match(trava(f7('410839', AJC, { lancamento: { acao, itens: AJC } }), 389, o), /mexe em 2025/, acao);
console.log('travas-do-vitor: ok');
