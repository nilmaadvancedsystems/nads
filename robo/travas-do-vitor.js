'use strict';
// As regras do Vitor que eram só texto (CLAUDE.md, skill alterdata) e agora a fila confere antes de qualquer tela (22/12/2026:
// "code ele de uma maneira que ele não precise de você depois, relacione todas as variáveis e condicionais").
// Só a decisão, sem tela e sem banco: trava(p, codigo) devolve o motivo da recusa, ou '' quando o pedido pode seguir.
//
// AS VARIÁVEIS
//   ANO_MINIMO   o ano mais antigo em que o robô altera, exclui ou concilia (17/12/2026: "não mexa em 2025, apenas em 2026,
//                pelo amor de deus"). Muda pelo ALTERDATA_ANO_MINIMO do ambiente.
//   INTOCAVEIS   por empresa, as contas que ele mandou deixar quietas (17/12/2026, a 429: "deixa prefeitura quieta").
//
// AS CONDIÇÕES
//   1. pedido que só lê (razão, consulta, explorar, balancete, relatórios)      → passa
//   2. pedido que grava (alterar, excluir, F7, bloco, inserir, substituir contas) com período ou data antes do ANO_MINIMO → recusa
//   3. pedido que grava numa conta intocável da empresa (a consultada, a devedora, a credora, a nova ou a antiga)       → recusa
//   EXCECAO da 2 (30/12/2026, o Vitor: "Pode marcar", "Pode liberar"): só o F7 linha a linha, só nas LINHAS_DE_2025 abaixo (notas
//   de 2025 pagas em 2026, na 389). Só a marca: lançar, trocar conta, excluir e o F7 em bloco continuam recusados em 2025.
// A importação por planilha fica de fora da condição 2: outras pessoas importam pela Tarefa (o Creditor de 2025 da 292).

const ANO_MINIMO = Number(process.env.ALTERDATA_ANO_MINIMO) || 2026;
const INTOCAVEIS = { 429: { 90508: 'PREFEITURA' } };

// por empresa e conta, as linhas de 2025 em que ele liberou o F7: 'dd/mm/aaaa lado valor'
const LINHAS_DE_2025 = {
  389: {
    410839: ['02/12/2025 C 5866,34', '20/12/2025 D 3315,74'],                                              // AJC10, NF 671
    23537: ['21/11/2025 C 1343,68', '21/11/2025 C 1784,58', '08/12/2025 D 950,30', '23/12/2025 D 544,49'], // BRW, NF 212960
    32123: ['29/12/2025 C 1221,45'],                                                                       // TECIDOS, NF 24088470
    21719: ['20/10/2025 C 1677,00', '14/11/2025 D 419,25', '18/12/2025 D 419,25'],                         // FUJIOKA, NF 1255076
  },
};

const SO_LE = ['explorar', 'explorarInserir', 'explorarLote'];
const CAMPOS_DE_CONTA = ['debito', 'credito', 'debitoAntes', 'creditoAntes'];

/** Os anos de tudo que parece data (dd/mm/aaaa) ou competência (aaaa-mm) dentro de um valor qualquer. */
function anosDe(v, anos = new Set()) {
  if (typeof v === 'string') {
    let m = /^[0-3][0-9]\/[01][0-9]\/(20[0-9]{2})$/.exec(v); if (m) anos.add(Number(m[1]));
    m = /^(20[0-9]{2})-[01][0-9]$/.exec(v); if (m) anos.add(Number(m[1]));
  } else if (Array.isArray(v)) v.forEach(x => anosDe(x, anos));
  else if (v && typeof v === 'object') Object.values(v).forEach(x => anosDe(x, anos));
  return anos;
}

/** As contas em que o pedido toca: a consultada, a contrapartida nova e as de cada lançamento ou item. */
function contasDe(p) {
  const L = p.lancamento && typeof p.lancamento === 'object' ? p.lancamento : {};
  const contas = [p.conta, p.contrapartida, p.de, p.para];
  for (const x of [L, ...(Array.isArray(L.itens) ? L.itens : [])]) if (x && typeof x === 'object') for (const k of CAMPOS_DE_CONTA) contas.push(x[k]);
  return [...new Set(contas.filter(c => typeof c === 'string' && c).map(c => c.replace(/[^\d]/g, '')))];
}

/** O pedido grava no Contábil? (a consulta, o razão e o explorar só leem) */
function grava(p) {
  const tipo = (p && p.tipo) || '';
  if (tipo === 'substituirContas') return true;
  if (tipo !== 'razaoConta') return false;
  const L = p.lancamento && typeof p.lancamento === 'object' ? p.lancamento : null;
  return !!p.contrapartida || !!(L && !SO_LE.includes(L.acao));
}

/** O F7 que ele liberou em 2025: linha a linha (cada uma com a posição dela), somando zero, e as de 2025 todas na lista. */
function f7Liberado(p, codigo, anoMinimo) {
  const L = p.lancamento;
  const linhas = (LINHAS_DE_2025[Number(codigo)] || {})[String(p.conta || '').replace(/[^\d]/g, '')];
  if (!linhas || p.tipo !== 'razaoConta' || p.contrapartida || !L || L.acao !== 'conciliar' || !Array.isArray(L.itens) || !L.itens.length) return false;
  if (Object.keys(L).some(k => k !== 'acao' && k !== 'itens')) return false;
  const restam = [...linhas];
  let soma = 0;
  for (const x of L.itens) {
    if (!x || !Number.isInteger(x.linha) || x.linha < 1 || !['D', 'C'].includes(x.lado) || !/^[0-3]\d\/[01]\d\/20\d\d$/.test(x.data) || !/^[0-9.]+,\d\d$/.test(x.valor)) return false;
    const valor = x.valor.replace(/\./g, '');
    soma += (x.lado === 'D' ? -1 : 1) * Number(valor.replace(',', ''));
    if (Number(x.data.slice(6)) >= anoMinimo) continue;
    const i = restam.indexOf(x.data + ' ' + x.lado + ' ' + valor);
    if (i < 0) return false;
    restam.splice(i, 1);
  }
  return soma === 0;
}

function trava(p, codigo, o = {}) {
  if (!p || !grava(p)) return '';
  const anoMinimo = o.anoMinimo || ANO_MINIMO;
  const intocaveis = (o.intocaveis || INTOCAVEIS)[Number(codigo)] || {};
  const velho = [...anosDe([p.competencia, p.ate, p.lancamento])].filter(a => a < anoMinimo).sort()[0];
  if (velho && !f7Liberado(p, codigo, anoMinimo)) return 'recusado: o pedido mexe em ' + velho + ', e o robô só altera de ' + anoMinimo + ' em diante (regra do Vitor)';
  const quieta = contasDe(p).find(c => intocaveis[c]);
  if (quieta) return 'recusado: a conta ' + intocaveis[quieta] + ' (' + quieta + ') da ' + Number(codigo) + ' não se mexe (regra do Vitor)';
  return '';
}

module.exports = { trava, grava, anosDe, contasDe, ANO_MINIMO, INTOCAVEIS };
