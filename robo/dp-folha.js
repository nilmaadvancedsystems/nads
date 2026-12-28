// O custo da folha de cada mês pelo backup do Alterdata (28/12/2026; o dono, vendo o RH da FITO: "nao tem gasto com folha?"). Lê
// wdp.r<empresa>: uma linha por funcionário e evento, SEM a coluna do funcionário; daqui só saem totais do mês. A conta foi
// conferida com a FITO de 11/2026: o FGTS (1.614,95 da folha + 713,46 do 13º) dá os 2.328,41 da guia, sem o consignado.
//
//   tpevento A soma, D desconta; stpagamento A é o que se paga; N é o encargo (o FGTS)
//   processos: M folha, F férias, R rescisão, 1 e 2 as parcelas do 13º
//   base      os salários, férias, 13º e rescisão brutos (sem o salário-família, que o INSS devolve, e sem o arredondamento)
//   o desconto da 1ª parcela na 2ª não é desconto do funcionário: abate do bruto (senão o 13º contaria duas vezes)
//   o 'Ajuste FGTS 13º' fica fora: não tem base de cálculo e não se sabe se vai na guia (o mesmo em lcdpr-folha.js)
//   férias dentro da folha (M) não entram: já estão no processo F
// O mês só aparece com a folha (M) calculada: antes disso teria só as férias ou o 13º.
'use strict';
const PROCESSOS = new Set(['M', 'F', 'R', '1', '2']);
const COLUNAS = ['tpprocesso', 'dtinicial', 'tpevento', 'stpagamento', 'vlevento', 'idevento'];
const chave = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const centavos = n => Math.round(n * 100) / 100 || 0;

/** Junta as linhas de uma empresa sem guardá-las; desde = 'aaaa-mm', o primeiro mês que interessa. */
function somadorDaFolha(desde) {
  const somas = new Map();
  return {
    linha(o) {
      const mes = String(o.dtinicial || '').slice(0, 7), processo = String(o.tpprocesso || ''), valor = Number(o.vlevento);
      if (!/^\d{4}-\d{2}$/.test(mes) || mes < desde || !PROCESSOS.has(processo) || !Number.isFinite(valor)) return;
      const k = [mes, processo, o.tpevento, o.stpagamento, o.idevento].join('|');
      const s = somas.get(k) || { mes, processo, tipo: o.tpevento, pagamento: o.stpagamento, evento: String(o.idevento), valor: 0, linhas: 0 };
      s.valor += valor; s.linhas++;
      somas.set(k, s);
    },
    somas: () => [...somas.values()],
  };
}

/** Os meses da folha: [{ competencia, base, fgts, funcionarios, proventos, descontos, liquido, inss, irrf, holerites }]. */
function mesesDaFolha(somas, eventos) {
  const meses = new Map(), comFolha = new Set();
  for (const s of somas) {
    const nome = chave(eventos.get(s.evento));
    if (s.processo === 'M') comFolha.add(s.mes);
    if (s.processo === 'M' && nome.includes('ferias')) continue;
    const m = meses.get(s.mes) || { base: 0, fgts: 0, proventos: 0, descontos: 0, inss: 0, irrf: 0, pessoas: 0 };
    meses.set(s.mes, m);
    if (s.processo === 'M') m.pessoas = Math.max(m.pessoas, s.linhas);
    if (s.pagamento !== 'A') { if (s.tipo === 'A' && nome.includes('fgts') && !nome.startsWith('ajuste')) m.fgts += s.valor; continue; }
    if (s.tipo === 'A') {
      m.proventos += s.valor;
      if (!/^arredondamento|^salario familia/.test(nome)) m.base += s.valor;
    } else if (s.tipo === 'D') {
      if (s.processo === '2' && /1a\.? parcela/.test(nome)) { m.proventos -= s.valor; m.base -= s.valor; continue; }
      m.descontos += s.valor;
      if (/^inss/.test(nome)) m.inss += s.valor;
      if (/^irrf/.test(nome)) m.irrf += s.valor;
    }
  }
  return [...meses].filter(([c, m]) => comFolha.has(c) && m.base > 0).sort((a, b) => a[0].localeCompare(b[0])).map(([competencia, m]) => ({
    competencia, base: centavos(m.base), fgts: centavos(m.fgts), funcionarios: m.pessoas, proventos: centavos(m.proventos), descontos: centavos(m.descontos),
    liquido: centavos(m.proventos - m.descontos), inss: centavos(m.inss), irrf: centavos(m.irrf), holerites: m.pessoas,
  }));
}

/** Soma os meses de várias empresas (o link de um grupo). */
function juntarFolhas(listas) {
  const porMes = new Map();
  for (const m of [].concat(...listas)) {
    const t = porMes.get(m.competencia);
    if (!t) { porMes.set(m.competencia, { ...m }); continue; }
    for (const k of Object.keys(m)) if (k !== 'competencia') t[k] = centavos(t[k] + m[k]);
  }
  return [...porMes.values()];
}

/** O histórico do RH com a folha do backup: em cada mês vale a mais completa (a guia do FGTS pode ser de parte das empresas). */
function comAFolhaDoDp(historico, folha) {
  const porMes = new Map((historico || []).map(m => [m.competencia, m]));
  for (const m of folha || []) { const h = porMes.get(m.competencia); if (!h || !(h.base > m.base)) porMes.set(m.competencia, { ...m, fonte: 'dp' }); }
  return [...porMes.values()].sort((a, b) => a.competencia.localeCompare(b.competencia)).slice(-12);
}

module.exports = { COLUNAS, somadorDaFolha, mesesDaFolha, juntarFolhas, comAFolhaDoDp };
