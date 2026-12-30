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
//   EXCECAO da 2 (30/12/2026, o Vitor: "Pode liberar", "puxa o periodo de 2020 ate dez 2026 e vem dando f7 em tudo", "dez de 2025
//   pra tras so fica no f7, nao altera nada"): só a marca (F7 e F6), só nas contas de F7_ANTES_DE_2026, somando zero (quem soma é
//   a fila). Lançar, trocar conta e excluir continuam recusados antes de 2026.
// A importação por planilha fica de fora da condição 2: outras pessoas importam pela Tarefa (o Creditor de 2025 da 292).

const ANO_MINIMO = Number(process.env.ALTERDATA_ANO_MINIMO) || 2026;
const INTOCAVEIS = { 429: { 90508: 'PREFEITURA' } };

// por empresa, desde que ano e em que contas (clientes e fornecedores) ele liberou o F7
const F7_ANTES_DE_2026 = {
  389: { desde: 2020, contas: ['20296', '21719', '21845', '23537', '24422', '24490', '24924', '26636', '32123', '370232', '385828', '390770', '404644', '410839'] },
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

/** O F7 que ele liberou antes de 2026: linha a linha (cada uma com a posição dela) ou o refazer da conta inteira, sem mais nada. */
function f7Liberado(p, codigo, velho) {
  const L = p.lancamento, regra = F7_ANTES_DE_2026[Number(codigo)];
  if (!regra || velho < regra.desde || p.tipo !== 'razaoConta' || p.contrapartida || p.pesquisa) return false;
  if (!regra.contas.includes(String(p.conta || '').replace(/[^\d]/g, ''))) return false;
  if (!L || L.acao !== 'conciliar' || !Array.isArray(L.itens) || Object.keys(L).some(k => !['acao', 'historico', 'itens', 'conciliadas'].includes(k))) return false;
  if (L.historico === 'refazerF7') return Array.isArray(L.conciliadas) && L.conciliadas.length > 1;
  return L.historico === undefined && L.itens.length > 0 && L.itens.every(x => x && Number.isInteger(x.linha) && x.linha >= 1);
}

function trava(p, codigo, o = {}) {
  if (!p || !grava(p)) return '';
  const anoMinimo = o.anoMinimo || ANO_MINIMO;
  const intocaveis = (o.intocaveis || INTOCAVEIS)[Number(codigo)] || {};
  const velho = [...anosDe([p.competencia, p.ate, p.lancamento])].filter(a => a < anoMinimo).sort()[0];
  if (velho && !f7Liberado(p, codigo, velho)) return 'recusado: o pedido mexe em ' + velho + ', e o robô só altera de ' + anoMinimo + ' em diante (regra do Vitor)';
  const quieta = contasDe(p).find(c => intocaveis[c]);
  if (quieta) return 'recusado: a conta ' + intocaveis[quieta] + ' (' + quieta + ') da ' + Number(codigo) + ' não se mexe (regra do Vitor)';
  return '';
}

module.exports = { trava, grava, anosDe, contasDe, ANO_MINIMO, INTOCAVEIS };
