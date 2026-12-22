'use strict';
// O cliente que fecha dia credor (22/12/2026, a rotina que o Vitor ensinou na 429; "code ele de uma maneira que ele não precise de você
// depois, relacione todas as variáveis e condicionais"). Só a leitura e a decisão, sem tela e sem banco: quem roda os roteiros é a fila.
//
// A regra dele: "cliente nunca fecha dia credor (a lógica do adiantamento a fornecedor ao contrário)". O recebimento que chega antes da
// nota vai para Adiantamento de clientes com a data, o valor e o histórico do banco, e o adiantamento paga nota a nota, da mais antiga
// para a mais nova. O adiantamento também nunca fica devedor.
//
// AS VARIÁVEIS (o que muda de empresa para empresa; vem do pedido, nunca adivinhado aqui)
//   conta          a conta do cliente (429: LUCAS 32212)
//   adiantamento   Adiantamento de clientes (429: 12522)
//   juros          Juros recebidos (429: 42001)
//   caixa          Caixa (10101)
//   bancos         as contas dos bancos da empresa (429: 10509, 10510...)
//   ano            só mexe neste ano; linha de outro ano para tudo
//   saldoAnterior  o saldo do cliente antes do período, em centavos (devedor = negativo)
//   intocaveis     contas que o Vitor mandou deixar quietas (429: PREFEITURA 90508)
//
// AS CONDIÇÕES, na ordem em que são olhadas (decidir() devolve qual valeu, em "caso")
//   1. conta na lista dos intocáveis                                   → nada ("intocavel")
//   2. linha fora do ano                                               → para ("foraDoAno")
//   3. nenhum dia fecha credor                                         → nada, só o F7 ("certo")
//   4. termina credor: recebeu mais do que as notas                    → para: recebimento em dobro ou nota à vista no Caixa ("pagoAMais")
//   5. fecha dia credor e termina zerado ou devedor                    → refaz os recebimentos pelo adiantamento ("refazer")
//      5a. contrapartida é um banco ou o Caixa  → D ela / C adiantamento, mesma data e valor
//      5b. contrapartida é o adiantamento       → o crédito já está lá; só a baixa é refeita
//      5c. contrapartida em branco (múltiplo)   → precisa das partidas; sem elas, ou se não somam o recebimento, para ("semPartidas")
//      5d. partida de juros recebidos           → o juro volta igual, contra o mesmo banco
//      5e. contrapartida desconhecida           → para ("contaDesconhecida")
//      5f. centavos do Caixa num múltiplo (até 0,05, o acerto de arredondamento) → não volta; o cliente fica com esses centavos a mais
//   6. a simulação do plano (dia a dia) ainda deixa o cliente credor ou o adiantamento devedor → para ("naoFecha")

const cr = require('./conferir-rescisao');

const LIMITE_HISTORICO = 200;
const HIST_BAIXA = '00252';
const ARREDONDAMENTO = 5;   // centavos

const cent = v => Math.round(Number(v) * 100);
const iso = d => d.a + '-' + String(d.m).padStart(2, '0') + '-' + String(d.d).padStart(2, '0');
const somar = ls => ls.reduce((a, x) => a + x, 0);

/** O fim de cada dia: [[data, saldo em centavos]]. movimentos = [[data iso, centavos com sinal: crédito positivo]]. */
function saldoPorDia(movimentos, inicial = 0) {
  const dia = {};
  for (const [d, v] of movimentos) dia[d] = (dia[d] || 0) + v;
  let s = inicial;
  return Object.keys(dia).sort().map(d => [d, s += dia[d]]);
}

/** A nota de uma linha a débito: "... n° 204929-84172355587-LUCAS AVILA SOUZA" → o documento e o resto do histórico. */
function notaDaLinha(l) {
  const m = /n[°ºo.]*\s*(\d+)-(.*)$/i.exec(l.historico || '');
  return { data: iso(l.data), cent: -cent(l.valor), documento: m ? m[1] : '', texto: m ? m[1] + '-' + m[2].trim() : String(l.historico || '').trim() };
}

/** As notas que somam exatamente o alvo (as mais antigas primeiro); null se não há, ou se há notas demais para tentar. */
function notasQueSomam(notas, alvo) {
  let voltas = 0;
  const f = (k, falta) => {
    if (falta === 0) return [];
    if (falta < 0 || k >= notas.length || ++voltas > 200000) return null;
    const a = f(k + 1, falta - notas[k].cent);
    return a ? [k, ...a] : f(k + 1, falta);
  };
  return f(0, alvo);
}

/** Paga as notas com o adiantamento, da mais antiga para a mais nova, no primeiro dia em que há nota e crédito. */
function baixarNotaANota(creditos, notas) {
  const abertas = [], baixas = [];
  let saldo = 0;
  for (const d of [...new Set([...creditos.map(c => c.data), ...notas.map(n => n.data)])].sort()) {
    for (const n of notas) if (n.data === d) abertas.push({ ...n, falta: n.cent });
    for (const c of creditos) if (c.data === d) saldo += c.cent;
    while (saldo > 0 && abertas.length) {
      const n = abertas[0], v = Math.min(saldo, n.falta);
      baixas.push({ data: d, cent: v, nota: n, parcial: v < n.cent });
      saldo -= v; n.falta -= v;
      if (!n.falta) abertas.shift();
    }
  }
  return { baixas, sobra: saldo, abertas };
}

const parar = (caso, motivo, mais = {}) => ({ caso, motivo, parar: true, excluir: [], lancamentos: [], ...mais });

/**
 * O plano de um cliente. linhas = lerRazao do cliente (crédito positivo). partidas(l) devolve as partidas de um recebimento de
 * contrapartida em branco: [{ conta, cent, historico? }]. historicoDoBanco(data, cent, conta) devolve o histórico original do extrato,
 * ou '' (aí vale o que já está no lançamento). creditosQueFicam = os créditos do cliente que já estão no adiantamento e continuam lá.
 */
function decidir(o) {
  const { conta, adiantamento, juros, caixa, bancos = [], ano, linhas, intocaveis = [], creditosQueFicam = [] } = o;
  const saldoAnterior = Number(o.saldoAnterior || 0);
  const partidas = o.partidas || (() => null);
  const historicoDoBanco = o.historicoDoBanco || (() => '');
  if (intocaveis.map(String).includes(String(conta))) return { caso: 'intocavel', motivo: 'o Vitor mandou não mexer nesta conta', excluir: [], lancamentos: [] };
  const fora = linhas.find(l => !l.data || l.data.a !== Number(ano));
  if (fora) return parar('foraDoAno', 'há linha fora de ' + ano + ': ' + cr.dataTexto(fora.data));

  const mov = linhas.map(l => [iso(l.data), cent(l.valor)]);
  const dias = saldoPorDia(mov, saldoAnterior);
  const credores = dias.filter(x => x[1] > 0);
  if (!credores.length) return { caso: 'certo', motivo: 'nenhum dia fecha credor', excluir: [], lancamentos: [], credoresAntes: [] };
  const final = dias[dias.length - 1][1];
  if (final > 0) return parar('pagoAMais', 'termina credor em ' + cr.brl(final / 100) + ': ver recebimento em dobro ou nota à vista no Caixa', { credoresAntes: credores });

  // refaz do começo do mês do primeiro dia credor em diante: o que veio antes estava certo e fica
  const desde = credores[0][0].slice(0, 8) + '01';
  const recebimentos = linhas.filter(l => l.valor > 0);
  const ficam = recebimentos.filter(l => iso(l.data) < desde);
  const saem = recebimentos.filter(l => iso(l.data) >= desde);
  const lancamentos = [];
  const lancar = (debito, credito, data, v, historico, codigo = '', documento = '') =>
    lancamentos.push({ debito: String(debito), credito: String(credito), data, cent: v, historico: String(historico).slice(0, LIMITE_HISTORICO), codigo, documento });
  const creditos = creditosQueFicam.map(c => ({ ...c }));
  for (const l of saem) {
    const d = iso(l.data), v = cent(l.valor);
    const ps = l.contrapartida ? [{ conta: l.contrapartida, cent: v }] : partidas(l);
    if (!ps || !ps.length) return parar('semPartidas', 'o recebimento de ' + cr.dataTexto(l.data) + ' ' + cr.brl(v / 100) + ' é múltiplo e não achei as partidas');
    const doJuro = somar(ps.filter(p => String(p.conta) === String(juros)).map(p => p.cent));
    const doDebito = somar(ps.filter(p => String(p.conta) !== String(juros)).map(p => p.cent));
    if (doDebito - doJuro !== v) return parar('semPartidas', 'as partidas de ' + cr.dataTexto(l.data) + ' não somam o recebimento de ' + cr.brl(v / 100));
    let falta = doJuro;
    for (const p of ps.filter(x => String(x.conta) !== String(juros))) {
      const c = String(p.conta);
      if (c === String(adiantamento)) continue;                       // 5b: o crédito já está no adiantamento
      if (c === String(caixa) && ps.length > 1 && p.cent <= ARREDONDAMENTO) continue;   // 5f
      if (c !== String(caixa) && !bancos.map(String).includes(c)) return parar('contaDesconhecida', 'o recebimento de ' + cr.dataTexto(l.data) + ' é contra a conta ' + c + ', que não é banco, Caixa nem adiantamento');
      const hist = (c !== String(caixa) && historicoDoBanco(d, p.cent, c)) || p.historico || l.historico;
      const j = Math.min(falta, p.cent);
      if (j) { lancar(c, juros, d, j, 'Juros recebidos - ' + hist); falta -= j; }
      if (p.cent - j) { lancar(c, adiantamento, d, p.cent - j, hist); creditos.push({ data: d, cent: p.cent - j }); }
    }
    if (falta) return parar('semPartidas', 'os juros de ' + cr.dataTexto(l.data) + ' não têm banco nem Caixa para ir contra');
  }

  // as notas ainda abertas: tira o que os recebimentos que ficam já pagaram (a soma exata; sem ela, da mais antiga para a mais nova)
  let notas = linhas.filter(l => l.valor < 0).map(notaDaLinha);
  if (saldoAnterior < 0) notas.unshift({ data: (Number(ano) - 1) + '-12-31', cent: -saldoAnterior, documento: '', texto: '', saldoAnterior: true });
  for (const l of ficam) {
    const d = iso(l.data);
    const ate = notas.filter(n => n.data <= d);
    const certas = notasQueSomam(ate, cent(l.valor));
    if (certas) { const tirar = new Set(certas.map(k => ate[k])); notas = notas.filter(n => !tirar.has(n)); continue; }
    let v = cent(l.valor);
    for (const n of ate) { const x = Math.min(v, n.cent); n.cent -= x; v -= x; if (x) n.jaPagaEmParte = true; }
    notas = notas.filter(n => n.cent > 0);
  }
  const { baixas, sobra } = baixarNotaANota(creditos, notas);
  for (const b of baixas) {
    if (b.nota.saldoAnterior) lancar(adiantamento, conta, b.data, b.cent, 'Pela baixa do adiantamento conf saldo anterior de ' + (Number(ano) - 1));
    else if (b.parcial || b.nota.jaPagaEmParte) lancar(adiantamento, conta, b.data, b.cent, 'Pela baixa parcial do adiantamento conf NF ' + b.nota.texto, '', b.nota.documento);
    else lancar(adiantamento, conta, b.data, b.cent, b.nota.texto, HIST_BAIXA, b.nota.documento);
  }

  // a prova, antes de tocar no Alterdata: nenhum dia do cliente credor, nenhum dia do adiantamento devedor
  const doPlano = c => lancamentos.filter(x => x.credito === String(c)).map(x => [x.data, x.cent]).concat(lancamentos.filter(x => x.debito === String(c)).map(x => [x.data, -x.cent]));
  const saemSet = new Set(saem);
  const cliente = saldoPorDia(linhas.filter(l => !saemSet.has(l)).map(l => [iso(l.data), cent(l.valor)]).concat(doPlano(conta)), saldoAnterior);
  const adiant = saldoPorDia(creditosQueFicam.map(c => [c.data, c.cent]).concat(doPlano(adiantamento)));
  const ruimC = cliente.filter(x => x[1] > 0), ruimA = adiant.filter(x => x[1] < 0);
  if (ruimC.length || ruimA.length) return parar('naoFecha', 'o plano ainda deixa ' + (ruimC.length ? 'o cliente credor em ' + ruimC[0][0] : 'o adiantamento devedor em ' + ruimA[0][0]), { credoresAntes: credores });
  return { caso: 'refazer', motivo: credores.length + ' dia(s) credor(es), o primeiro em ' + credores[0][0], credoresAntes: credores, desde,
    excluir: saem.map(l => ({ data: iso(l.data), cent: cent(l.valor), historico: l.historico })), lancamentos, sobraNoAdiantamento: sobra, saldoFinal: cliente[cliente.length - 1][1] };
}

/**
 * A pesquisa da exclusão em bloco: o começo do histórico que pega todas as linhas que saem e nenhuma outra do período. null = não há
 * (a fila não exclui nada). Mínimo de 12 letras, como a fila exige.
 */
function pesquisaQuePegaSo(saem, outras) {
  if (!saem.length) return null;
  const n = saem.map(x => cr.norm(x.historico)), fora = outras.map(x => cr.norm(x.historico));
  const palavras = n[0].split(' ');
  for (let tam = Math.min(6, palavras.length); tam >= 2; tam--) {
    for (let i = 0; i + tam <= palavras.length; i++) {
      const t = palavras.slice(i, i + tam).join(' ');
      if (t.length < 12 || t.length > 60 || /\d/.test(t)) continue;
      if (n.every(h => h.includes(t)) && !fora.some(h => h.includes(t))) return t;
    }
  }
  return null;
}

/** A conferência do F7 do Vitor (22/12/2026): a soma das linhas em "Conciliação manual" tem de dar 0,00. */
function f7Certo(linhas) {
  const c = linhas.filter(l => /conciliacao manual/.test(cr.norm(l.status)));
  const soma = somar(c.map(l => cent(l.valor)));
  return { certo: soma === 0, soma, conciliadas: c.length, abertas: linhas.length - c.length };
}

/** As linhas que ficam sem F7 para a soma das outras dar zero: as notas mais novas (cliente devedor). null = nenhuma combinação. */
function abertasDoF7(linhas) {
  const saldo = somar(linhas.map(l => cent(l.valor)));
  if (saldo === 0) return [];
  if (saldo > 0) return null;
  const notas = linhas.filter(l => l.valor < 0).reverse().map(l => ({ cent: -cent(l.valor), linha: l }));
  const k = notasQueSomam(notas, -saldo);
  return k ? k.map(i => notas[i].linha) : null;
}

/**
 * A posição da linha quando a pesquisa da Consulta de Movimentos é o valor dela (1 = a primeira). A pesquisa procura também na coluna
 * Saldo (22/12/2026, a 429, o MOYSES: "188,50" trouxe antes a baixa de 70,29, que deixou o saldo em 188,50, e o F6 foi na linha errada).
 */
function linhaNaPesquisa(linhas, linha) {
  const br = v => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const alvo = br(linha.valor);
  return linhas.filter(l => br(l.valor).includes(alvo) || (l.saldo !== undefined && br(l.saldo).includes(alvo))).indexOf(linha) + 1;
}

module.exports = { linhaNaPesquisa, decidir, saldoPorDia, notaDaLinha, notasQueSomam, baixarNotaANota, pesquisaQuePegaSo, f7Certo, abertasDoF7 };
