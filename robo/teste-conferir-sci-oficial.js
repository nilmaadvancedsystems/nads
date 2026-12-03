'use strict';
// Testes do conferidor do balancete oficial (conferir-sci-oficial.js). Lê o arquivo oficial de verdade quando ele existe
// (C:\nads-bancos\sci-ref\balancete_sci_66_2026-02a10.xlsx, empresa 66, 01/02/2026 a 31/10/2026); senão, pula essa parte.
// Rode:  node teste-conferir-sci-oficial.js
const fs = require('fs');
const c = require('./conferir-sci-oficial');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
function certo(nome, cond) { total++; if (!cond) { falhas++; console.log('FALHOU  ' + nome); } }

// ---------- numeroBr ----------
igual('br positivo', c.numeroBr('2.421.462,82'), 2421462.82);
igual('br zero', c.numeroBr('0,00'), 0);
igual('br vazio', c.numeroBr(''), 0);
igual('br com D', c.numeroBr('1.194.686,18 D'), 1194686.18);
igual('br com C vira negativo', c.numeroBr('500,00C'), -500);

// ---------- normaliza ----------
igual('tira acento e caixa', c.normaliza('  Caixa Econômica  Federal '), 'caixa economica federal');

// ---------- o arquivo oficial de verdade (se estiver na máquina) ----------
// O arquivo fica FORA do repositório (C:\nads-bancos\sci-ref) porque tem dados reais de cliente. O teste NÃO fixa valores
// do cliente no código: confere ESTRUTURA e a IDENTIDADE contábil (anterior + débito − crédito = atual), que valem para
// qualquer empresa sem expor saldo nenhum.
const OFICIAL = 'C:\\nads-bancos\\sci-ref\\balancete_sci_66_2026-02a10.xlsx';
const r2 = n => Math.round(n * 100) / 100;
// O oficial mostra magnitude: a identidade é "devedora" (ant+déb−créd=atual) OU "credora" (ant−déb+créd=atual).
const bateIdentidade = x => Math.abs(r2(x.anterior + x.debito - x.credito) - r2(x.atual)) <= 0.01
  || Math.abs(r2(x.anterior - x.debito + x.credito) - r2(x.atual)) <= 0.01;
if (fs.existsSync(OFICIAL)) {
  const bal = c.lerBalanceteOficial(fs.readFileSync(OFICIAL));
  certo('leu muitas contas', bal.length > 50);
  certo('toda conta obedece a identidade contábil (devedora ou credora)', bal.every(bateIdentidade));
  const ativo = bal.find(x => x.nome === 'ATIVO');
  certo('achou o ATIVO', !!ativo);
  if (ativo) {
    certo('ATIVO é nível 1', ativo.nivel === 1);
    certo('ATIVO é sintética', ativo.sintetica === true);
    certo('ATIVO tem saldo e movimento (números finitos)', [ativo.anterior, ativo.debito, ativo.credito, ativo.atual].every(Number.isFinite) && ativo.atual !== 0);
  }
  // 'CAIXA' (grupo, col 3 → nível 4) é sintética; 'Caixa' (folha, col 4 → nível 5) é analítica
  const caixaFolha = bal.find(x => x.nome === 'Caixa' && !x.sintetica);
  certo('achou a folha Caixa', !!caixaFolha);
  if (caixaFolha) {
    certo('a folha Caixa é nível 5', caixaFolha.nivel === 5);
    certo('a folha Caixa obedece a identidade contábil', bateIdentidade(caixaFolha));
  }
  const caixaGrupo = bal.find(x => x.nome === 'CAIXA');
  certo('o grupo CAIXA é sintética', !!caixaGrupo && caixaGrupo.sintetica === true);

  // ---------- compararBalancete contra o oficial ----------
  // monta um "leitor" a partir das folhas do oficial → tem que bater 100%
  const comoLeitor = bal.filter(x => !x.sintetica).map(x => ({
    descricao: x.nome, classificador: '', nivel: x.nivel, tipo: 1,
    saldoAnterior: x.anterior, debito: x.debito, credito: x.credito, saldoAtual: x.atual,
  }));
  const rOk = c.compararBalancete({ contas: comoLeitor }, bal);
  certo('idêntico ao oficial: bate', rOk.ok === true);
  certo('idêntico: zero divergências', rOk.divergentes.length === 0);
  certo('idêntico: zero só-no-oficial', rOk.soNoOficial.length === 0);
  certo('idêntico: casou várias folhas', rOk.batem.length > 30);

  // uma folha errada → acusa a divergência
  const errado = comoLeitor.map(x => x.descricao === 'Caixa' ? { ...x, saldoAtual: x.saldoAtual + 10 } : x);
  const rErr = c.compararBalancete({ contas: errado }, bal);
  certo('erro no Caixa: não bate', rErr.ok === false);
  certo('erro no Caixa: aponta a conta', rErr.divergentes.some(d => d.nome === 'Caixa' && d.campo === 'atual' && Math.abs(d.dif - 10) < 0.001));

  // uma folha que o leitor não trouxe (saldo de abertura sem lançamento) → cai em soNoOficial
  const semCaixa = comoLeitor.filter(x => x.descricao !== 'Caixa');
  const rFalta = c.compararBalancete({ contas: semCaixa }, bal);
  certo('folha faltando: aparece em soNoOficial', rFalta.soNoOficial.includes('Caixa'));
} else {
  console.log('(pulado: o arquivo oficial não está nesta máquina — ' + OFICIAL + ')');
}

console.log('\n' + (total - falhas) + '/' + total + ' ok' + (falhas ? ' — ' + falhas + ' FALHOU' : ''));
process.exit(falhas ? 1 : 0);
