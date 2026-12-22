'use strict';
// A conferência da rescisão (03/12/2026, a rotina que o Vitor ensinou na 363): o TRCT do DP contra a Rescisões a pagar do Contábil,
// funcionário por funcionário. Só a leitura e a decisão (sem tela): a fila (alterdata-fila.js, conferirRescisao) roda os roteiros.
//
// As regras que o Vitor deu:
// - primeiro, as verbas do TRCT que não estão na conta; depois, se a conta zera e, se não zera, por quê;
// - o salário-família da rescisão faltando: se ele está na INSS a recolher contra Salários a pagar e a Salários a pagar do mês
//   da rescisão NÃO zera (sobra o valor dele), troca a credora daquele lançamento para Rescisões a pagar; se a Salários zera (ou
//   não há o lançamento), lança novo: D INSS a recolher / C Rescisões a pagar, no último dia do mês da rescisão;
// - o pagamento tem de ser o líquido do TRCT: pelo caixa, altera para o líquido; pelo banco, não mexe em nada (só relata);
// - zerou: conciliação manual (F7).
const XLSX = require('xlsx');

const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const centavos = v => Math.round(Number(v) * 100);
const brl = v => (Number(v) < 0 ? '-' : '') + Math.abs(Number(v)).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
// o valor do Alterdata no campo (sem milhar: "1080,66")
const campo = v => Math.abs(Number(v)).toFixed(2).replace('.', ',');

function dinheiro(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const t = String(v == null ? '' : v).trim();
  if (/^-?[0-9.]+,[0-9]{2}$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return null;
}

function data(v) {
  if (typeof v === 'number' && v > 20000) {
    const d = XLSX.SSF.parse_date_code(v);
    return d ? { d: d.d, m: d.m, a: d.y } : null;
  }
  const m = /^([0-3]?[0-9])\/([01]?[0-9])\/([0-9]{4})$/.exec(String(v == null ? '' : v).trim());
  return m ? { d: Number(m[1]), m: Number(m[2]), a: Number(m[3]) } : null;
}
const dd = n => String(n).padStart(2, '0');
const dataTexto = x => x ? dd(x.d) + '/' + dd(x.m) + '/' + x.a : '';
const mesTexto = x => x ? dd(x.m) + '/' + x.a : '';
const ultimoDia = x => dataTexto({ d: new Date(x.a, x.m, 0).getDate(), m: x.m, a: x.a });

/** As linhas da planilha (sheet_to_json header:1) de um arquivo. */
function linhasDoArquivo(buf) {
  const wb = XLSX.read(buf, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null });
}

const RUBRICA = /^([0-9]{2,3}(?:\.[0-9])?)\s+(.+)$/;

/** O TRCT (o "XLS Relatório Arquivo" do DP): um bloco por funcionário, com o nome, o afastamento, as verbas e o líquido. */
function lerTrct(linhas) {
  const inicios = [];
  linhas.forEach((r, i) => { if ((r || []).some(c => norm(c).startsWith('termo de rescisao do contrato'))) inicios.push(i); });
  return inicios.map((ini, k) => {
    const bloco = linhas.slice(ini, k + 1 < inicios.length ? inicios[k + 1] : linhas.length);
    const embaixo = re => {
      for (let i = 0; i + 1 < bloco.length; i++) {
        const r = bloco[i] || [];
        for (let j = 0; j < r.length; j++) if (re.test(norm(r[j]))) return (bloco[i + 1] || [])[j];
      }
      return null;
    };
    const nome = String(embaixo(/^11 nome/) || '').trim().replace(/\s+/g, ' ');
    const afastamento = data(embaixo(/^26 data de afastamento/));
    const verbas = [];
    let liquido = null, fase = null;
    for (const r of bloco) {
      const cel = r || [];
      const t = cel.map(norm);
      if (t.some(x => x.startsWith('termo de quitacao'))) break;
      if (t.includes('verbas rescisorias')) fase = 'provento';
      if (t.includes('deducoes')) fase = 'desconto';
      const iLiq = t.indexOf('valor liquido');
      if (iLiq >= 0) { liquido = cel.slice(iLiq + 1).map(dinheiro).find(v => v != null); continue; }
      if (!fase) continue;
      for (let j = 0; j < cel.length; j++) {
        const m = RUBRICA.exec(String(cel[j] == null ? '' : cel[j]).trim());
        if (!m) continue;
        let v = null;
        for (let q = j + 1; q < cel.length; q++) {
          if (RUBRICA.test(String(cel[q] == null ? '' : cel[q]).trim())) break;
          const d = dinheiro(cel[q]);
          if (d != null) { v = d; break; }
        }
        if (v != null && centavos(v) > 0) verbas.push({ codigo: m[1], nome: m[2].trim().replace(/\s+/g, ' '), valor: v, tipo: fase });
      }
    }
    return { nome, afastamento, verbas, liquido: liquido == null ? null : Math.round(liquido * 100) / 100 };
  }).filter(f => f.nome);
}

/** O razão exportado da Consulta de Movimentos: valor positivo = crédito, negativo = débito. */
function lerRazao(linhas) {
  const cab = (linhas[0] || []).map(norm);
  const col = nome => cab.indexOf(nome);
  const c = { data: col('data'), contra: col('contrapartida'), desc: col('descricao'), valor: col('valor'), hist: col('descricao historico'), status: col('status conciliacao'), saldo: col('saldo') };
  if (c.valor < 0 || c.data < 0) throw new Error('o razão não tem as colunas Data e Valor');
  return linhas.slice(1).filter(r => r && r.length && dinheiro(r[c.valor]) != null).map(r => ({
    data: data(r[c.data]), contrapartida: String(r[c.contra] == null ? '' : r[c.contra]).trim(), descricao: String(r[c.desc] || '').trim(),
    valor: dinheiro(r[c.valor]), historico: String(r[c.hist] || '').trim(), status: String(r[c.status] || '').trim(), ...(c.saldo >= 0 && dinheiro(r[c.saldo]) != null ? { saldo: dinheiro(r[c.saldo]) } : {}),
  }));
}

const soma = ls => (ls.reduce((a, l) => a + centavos(l.valor), 0) / 100) || 0;   // o || 0 tira o -0
const ehPagamento = l => l.valor < 0 && (norm(l.historico).startsWith('pagamento') || /^(caixa|banco|bco)\b/.test(norm(l.descricao)));
const ehCaixa = l => /^caixa\b/.test(norm(l.descricao)) && !/economica|consignado|fgts/.test(norm(l.descricao));
const mesDaTag = h => { const m = /<\s*([01][0-9])\/([0-9]{4})\s*>/.exec(h || ''); return m ? m[1] + '/' + m[2] : ''; };

/**
 * Um funcionário: as verbas do TRCT contra as linhas dele na Rescisões a pagar. Devolve o que bate, o que falta, o pagamento, o
 * saldo e as correções que as regras mandam (sem a do salário-família decidida: essa precisa da Salários a pagar).
 */
function analisar(func, linhas) {
  const sobra = linhas.map((l, i) => ({ ...l, i }));
  const tira = l => { const k = sobra.findIndex(x => x.i === l.i); if (k >= 0) sobra.splice(k, 1); };
  const bate = [], faltando = [], obs = [];
  const pagamentos = sobra.filter(ehPagamento);
  pagamentos.forEach(tira);
  for (const v of func.verbas) {
    const alvo = centavos(v.valor);
    if (v.tipo === 'provento') {
      const l = sobra.find(x => x.valor > 0 && centavos(x.valor) === alvo);
      if (l) { tira(l); bate.push({ ...v, como: 'lançado' }); continue; }
      // o saldo de salário pode vir bruto, com as faltas num débito à parte
      const faltas = sobra.filter(x => x.valor < 0 && /falta/.test(norm(x.historico)));
      const par = faltas.map(f => ({ f, b: sobra.find(x => x.valor > 0 && centavos(x.valor) + centavos(f.valor) === alvo) })).find(x => x.b);
      if (par) { tira(par.f); tira(par.b); bate.push({ ...v, como: 'lançado bruto (' + brl(par.b.valor) + ') com as faltas (' + brl(-par.f.valor) + ') à parte' }); continue; }
      faltando.push(v);
    } else {
      const l = sobra.find(x => x.valor < 0 && centavos(-x.valor) === alvo);
      if (l) { tira(l); bate.push({ ...v, como: 'lançado' }); continue; }
      faltando.push(v);
    }
  }
  const saldo = soma(linhas);
  const pago = -soma(pagamentos);
  const correcoes = [];
  const sf = faltando.find(v => v.codigo === '62' || /salario.familia/.test(norm(v.nome)));
  if (sf) correcoes.push({ tipo: 'salarioFamilia', valor: sf.valor });
  if (func.liquido != null && pagamentos.length) {
    if (centavos(pago) !== centavos(func.liquido)) {
      if (pagamentos.length === 1 && ehCaixa(pagamentos[0])) {
        correcoes.push({ tipo: 'pagamentoCaixa', de: -pagamentos[0].valor, para: func.liquido, data: pagamentos[0].data, contrapartida: pagamentos[0].contrapartida });
      } else {
        obs.push('o pagamento (' + brl(pago) + ') não é o líquido do TRCT (' + brl(func.liquido) + ')' + (pagamentos.some(ehCaixa) ? '' : ': é pelo banco, não mexi'));
      }
    }
  } else if (func.liquido != null && !pagamentos.length) {
    obs.push('não achei o pagamento do líquido (' + brl(func.liquido) + ') na conta');
  }
  // o que a conta fica depois das correções; não zerando, o porquê
  const depois = saldo + correcoes.reduce((a, c) => a + (c.tipo === 'salarioFamilia' ? c.valor : c.tipo === 'pagamentoCaixa' ? c.de - c.para : 0), 0);
  return { bate, faltando, aMais: sobra.map(({ i, ...l }) => l), pagamentos: pagamentos.map(({ i, ...l }) => l), pago, saldo, correcoes, saldoDepois: (Math.round(depois * 100) / 100) || 0, obs };
}

/**
 * O salário-família faltando na Rescisões a pagar (a regra do Vitor): olha a Salários a pagar do funcionário no mês da rescisão.
 * editar: o lançamento de salário-família está lá (contra a INSS) e a Salários do mês sobra justo esse valor → troca a credora;
 * inserir: a Salários do mês zera (ou o lançamento não está lá) → lançamento novo.
 */
function decidirSalarioFamilia(func, valor, linhasSalarios) {
  const mes = mesTexto(func.afastamento);
  const doMes = linhasSalarios.filter(l => mesDaTag(l.historico) === mes);
  const lanc = doMes.find(l => l.valor > 0 && centavos(l.valor) === centavos(valor) && /salario.familia/.test(norm(l.historico)));
  const somaMes = soma(doMes);
  if (lanc && centavos(somaMes) !== 0 && centavos(Math.abs(somaMes)) === centavos(valor)) {
    return { acao: 'editar', mes, data: lanc.data, valor, porque: 'a Salários a pagar de ' + mes + ' sobra ' + brl(somaMes) + ': o salário-família foi para lá' };
  }
  return { acao: 'inserir', mes, data: ultimoDia(func.afastamento), valor,
    porque: lanc ? 'a Salários a pagar de ' + mes + ' zera: lançamento novo na rescisão' : 'o salário-família não está na Salários a pagar de ' + mes + ': lançamento novo' };
}

module.exports = { lerTrct, lerRazao, analisar, decidirSalarioFamilia, linhasDoArquivo, brl, campo, dataTexto, mesTexto, ultimoDia, norm, centavos, soma };
