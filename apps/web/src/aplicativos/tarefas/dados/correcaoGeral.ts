// A Correção geral da empresa (Vitor, 07/12/2026: "eu quero em vez de erros uma aba de correção geral da empresa, realmente
// boa"): o balancete do mês separado em áreas, cada conta com os últimos meses ao lado. O que entra para resolver: os erros que
// o robô achou (corrigir) e o que saiu diferente dos outros meses (conferir). O que a pessoa diz que está certo fica com o
// motivo e vale enquanto o saldo for aquele: mudou o saldo, volta para a lista.
import { formatos } from '@nads/core';
import { chaveDaConta, type ContaDoBalancete, type DadosDoBalancete } from './alterdataBalancete';
import { emReais, problemasDe, type EmpresaConferida, type Problema } from './errosDoBalancete';

export type AreaId = 'fecha' | 'dinheiro' | 'clientes' | 'fornecedores' | 'adiantamentos' | 'folha' | 'impostos' | 'resultado' | 'patrimonio';
export const AREAS: readonly { id: AreaId; nome: string }[] = [
  { id: 'fecha', nome: 'Débito e crédito' },
  { id: 'dinheiro', nome: 'Caixa e bancos' },
  { id: 'clientes', nome: 'Clientes' },
  { id: 'fornecedores', nome: 'Fornecedores' },
  { id: 'adiantamentos', nome: 'Adiantamentos' },
  { id: 'folha', nome: 'Folha e encargos' },
  { id: 'impostos', nome: 'Impostos' },
  { id: 'resultado', nome: 'Despesas e receitas' },
  { id: 'patrimonio', nome: 'Bens, dívidas e capital' },
];
/** quantos meses lado a lado (o aberto e os de antes) */
export const MESES_LADO_A_LADO = 4;

/** O que a pessoa decidiu no mês, guardado por empresa e competência. */
export interface Aceite { motivo: string; saldo: number; por: string; em: string }
export interface CorrecaoGuardada { aceites: Readonly<Record<string, Aceite>>; concluida: { por: string; em: string } | null }
export const SEM_CORRECAO: CorrecaoGuardada = { aceites: {}, concluida: null };

export interface Item {
  /** tipo e conta: o mesmo item, se voltar, é reconhecido */
  id: string;
  area: AreaId;
  /** corrigir = erro que o robô achou; conferir = diferente dos outros meses, pode estar certo */
  grau: 'corrigir' | 'conferir';
  titulo: string;
  texto: string;
  saldo: number;
  problema: Problema | null;
  aceite: Aceite | null;
}
export interface ContaNaArea {
  chave: string;
  conta: ContaDoBalancete;
  /** do mais antigo ao aberto; null = o mês não está guardado. No resultado, o movimento do mês; nas outras, o saldo */
  meses: readonly (number | null)[];
  item: Item | null;
}
export interface Area { id: AreaId; nome: string; contas: readonly ContaNaArea[]; itens: readonly Item[]; faltam: number; corrigir: number }

const centavos = (n: number) => Math.round(n * 100) / 100;
const norm = (s: string) => formatos.normalizarTexto(s);

// ---------- a área de cada conta ----------

const DO_ERRO: Readonly<Record<string, AreaId>> = {
  'nao-fecha': 'fecha', caixa: 'dinheiro', bancos: 'dinheiro', clientes: 'clientes', fornecedores: 'fornecedores', 'adiantamento-fornecedores': 'adiantamentos',
  'adiantamento-clientes': 'adiantamentos', 'adiantamento-salarial': 'adiantamentos', despesas: 'resultado', receitas: 'resultado',
};
const FOLHA = /\b(salari|ordenado|folha|trabalhist|inss|fgts|ferias|13|decimo terceiro|previdenci|pro labore|prolabore|rescis|encargos sociais|obrigacoes sociais)/;
const IMPOSTOS = /\b(impost|tribut|taxas|icms|ipi|pis|cofins|simples nacional|das|iss|issqn|irrf|irpj|csll|fisca)/;
const NO_ATIVO: readonly [AreaId, RegExp][] = [['dinheiro', /\b(caixa|banco|disponi|aplicac|numerario)/], ['clientes', /\b(cliente|duplicatas? a receber)/], ['impostos', IMPOSTOS]];
const NO_PASSIVO: readonly [AreaId, RegExp][] = [['fornecedores', /\b(fornecedor|duplicatas? a pagar)/], ['folha', FOLHA], ['impostos', IMPOSTOS]];

/** Pelo grupo mais perto da conta, subindo no plano; o nome dela só decide quando o grupo não diz (um cliente pode se chamar "Caixa Escolar"). */
export function areaDaConta(nome: string, acima: readonly string[]): AreaId {
  const topo = norm(acima[0] || '');
  const ativo = /^ativo\b/.test(topo);
  if (!ativo && !/^passivo\b/.test(topo)) return 'resultado';
  const grupos = acima.slice(1).map(norm).reverse();
  const regras = ativo ? NO_ATIVO : NO_PASSIVO;
  const areasDe = (s: string) => (/\badiantamento/.test(s) ? ['adiantamentos' as const] : regras.filter(([, r]) => r.test(s)).map(([a]) => a));
  for (const g of grupos) {
    const achadas = areasDe(g);
    if (achadas.length === 1) return achadas[0];
    // "Obrigações trabalhistas e tributárias": quem diz é a conta
    if (achadas.length) return areasDe(norm(nome))[0] || achadas[0];
  }
  return areasDe(norm(nome))[0] || 'patrimonio';
}

// ---------- o que saiu diferente dos outros meses ----------

/** menos que isto não vale a conferência */
const MINIMO = 200;
const DE_LONGO_PRAZO = /\b(parcelament|provis|longo prazo|nao circulante|diferid)/;
const ultimos = (v: readonly (number | null)[]) => v.slice(0, -1).filter((x): x is number => x != null);

/** Pode estar certo: só o que costuma ser esquecimento. Precisa dos três meses de antes guardados. */
function diferente(area: AreaId, c: ContaDoBalancete, meses: readonly (number | null)[], acima: readonly string[], mesAntes: string, pagaTodoMes: boolean): { tipo: string; titulo: string; texto: string } | null {
  const antes = ultimos(meses);
  if (antes.length < MESES_LADO_A_LADO - 1) return null;
  const agora = meses[meses.length - 1] || 0, menor = Math.min(...antes.map(Math.abs)), maior = Math.max(...antes.map(Math.abs));
  if (area === 'resultado') {
    const mesmoLado = antes.every(v => v < 0) || antes.every(v => v > 0);
    // só compara a conta que tem todo mês e quase não muda: a que varia muito não diz nada
    if (!mesmoLado || menor < MINIMO || maior > menor * 1.5) return null;
    const media = centavos(antes.reduce((t, v) => t + Math.abs(v), 0) / antes.length);
    if (!agora) return { tipo: 'faltou', titulo: 'Sem lançamento neste mês', texto: 'Teve lançamento nos três meses de antes, com média de ' + emReais(media) + ', e neste mês não tem. Veja se falta lançar.' };
    if (Math.abs(agora) >= media * 2) return { tipo: 'maior', titulo: 'Bem maior que nos outros meses', texto: 'A média dos três meses de antes é ' + emReais(media) + ', e neste mês deu ' + emReais(agora) + '. Veja se entrou em dobro ou na conta errada.' };
    if (Math.abs(agora) <= media / 2) return { tipo: 'menor', titulo: 'Bem menor que nos outros meses', texto: 'A média dos três meses de antes é ' + emReais(media) + ', e neste mês deu ' + emReais(agora) + '. Veja se falta parte dos lançamentos.' };
    return null;
  }
  // só a que se paga todo mês: a parada há tempo ou a provisão não é esquecimento deste mês
  if (pagaTodoMes && (area === 'folha' || area === 'impostos') && c.saldoAnterior >= MINIMO && !c.debito && ![c.descricao, ...acima].some(x => DE_LONGO_PRAZO.test(norm(x)))) {
    return { tipo: 'sem-pagar', titulo: 'Sem pagamento neste mês', texto: 'A conta veio de ' + mesAntes + ' com ' + emReais(c.saldoAnterior) + ' a pagar, e neste mês não tem pagamento. Veja se falta lançar a guia ou o recibo.' };
  }
  if (area === 'adiantamentos' && Math.abs(agora) >= MINIMO && antes.every(v => Math.abs(v - agora) < 0.005) && !c.debito && !c.credito) {
    return { tipo: 'parado', titulo: 'Parado há ' + MESES_LADO_A_LADO + ' meses', texto: 'O adiantamento de ' + emReais(agora) + ' continua igual desde antes. Veja se a nota já chegou e falta a baixa.' };
  }
  return null;
}

// ---------- a empresa no mês ----------

/** `meses`: do mais antigo ao aberto, null onde não há balancete guardado. */
export function montarCorrecao({ conferida, meses, guardada, mesAntes }: {
  conferida: EmpresaConferida | null; meses: readonly (DadosDoBalancete | null)[]; guardada: CorrecaoGuardada; /** "outubro" */ mesAntes: string;
}): { areas: Area[]; itens: Item[]; faltam: number; corrigir: number } {
  const atual = meses[meses.length - 1];
  const comAceite = (i: Omit<Item, 'aceite'>): Item => {
    const a = guardada.aceites[i.id];
    return { ...i, aceite: a && Math.abs(a.saldo - i.saldo) < 0.005 ? a : null };
  };
  const nomes = new Map<string, string>();
  for (const c of atual?.contas || []) if (c.tipo === 0 && !nomes.has(c.classificador)) nomes.set(c.classificador, c.descricao);
  const acimaDe = (classificador: string) => {
    const partes = classificador.split('.');
    return partes.slice(1).map((_, i) => nomes.get(partes.slice(0, i + 1).join('.')) || '');
  };
  const porMes = meses.map(m => m && new Map(m.contas.filter(c => c.tipo === 1).map(c => [chaveDaConta(c), c])));
  const problemas = problemasDe(conferida?.erros || []);
  const usados = new Set<Problema>();
  const contas: (ContaNaArea & { area: AreaId })[] = [];
  const chaves = new Map<string, ContaDoBalancete>();
  for (const m of [...porMes].reverse()) for (const [k, c] of m || []) if (!chaves.has(k)) chaves.set(k, c);

  if (atual) for (const [chave, ultima] of chaves) {
    const conta = porMes[porMes.length - 1]!.get(chave) || { ...ultima, saldoAnterior: 0, debito: 0, credito: 0, saldoAtual: 0 };
    const problema = problemas.find(p => !usados.has(p) && p.erro.conta === conta.reduzida && Math.abs(p.erro.saldo - conta.saldoAtual) < 0.005) || null;
    const acima = acimaDe(conta.classificador);
    const area = (problema && DO_ERRO[problema.tipo]) || areaDaConta(conta.descricao, acima);
    const valores = porMes.map(m => { if (!m) return null; const c = m.get(chave); return !c ? 0 : area === 'resultado' ? centavos(c.debito + c.credito) : c.saldoAtual; });
    if (!problema && valores.every(v => !v) && !conta.debito && !conta.credito) continue;
    if (problema) usados.add(problema);
    const outro = problema ? null : diferente(area, conta, valores, acima, mesAntes, porMes.slice(0, -1).every(m => !!m?.get(chave)?.debito));
    const saldo = area === 'resultado' && !problema ? valores[valores.length - 1] || 0 : conta.saldoAtual;
    const item = problema ? comAceite({ id: problema.tipo + ':' + chave, area, grau: 'corrigir', titulo: problema.titulo, texto: '', saldo, problema })
      : outro ? comAceite({ id: outro.tipo + ':' + chave, area, grau: 'conferir', titulo: outro.titulo, texto: outro.texto, saldo, problema: null }) : null;
    contas.push({ chave, conta, meses: valores, item, area });
  }
  // o erro sem a conta no balancete guardado (o mês que não fecha, ou o balancete que ainda não chegou) entra do mesmo jeito
  const soltos = problemas.filter(p => !usados.has(p)).map(p => comAceite({
    id: p.tipo + ':' + (p.erro.conta ?? ''), area: DO_ERRO[p.tipo] || 'patrimonio', grau: 'corrigir', titulo: p.titulo, texto: '', saldo: p.erro.saldo, problema: p,
  }));
  const peso = (c: ContaNaArea) => (!c.item ? 3 : c.item.aceite ? 2 : c.item.grau === 'corrigir' ? 0 : 1);
  const areas = AREAS.map(({ id, nome }): Area => {
    const daArea = contas.filter(c => c.area === id).sort((a, b) => peso(a) - peso(b) || a.conta.classificador.localeCompare(b.conta.classificador) || a.conta.reduzida - b.conta.reduzida);
    const itens = [...soltos.filter(i => i.area === id), ...daArea.flatMap(c => (c.item ? [c.item] : []))];
    const abertos = itens.filter(i => !i.aceite);
    return { id, nome, contas: daArea, itens, faltam: abertos.length, corrigir: abertos.filter(i => i.grau === 'corrigir').length };
  });
  const itens = areas.flatMap(a => a.itens);
  return { areas, itens, faltam: areas.reduce((t, a) => t + a.faltam, 0), corrigir: areas.reduce((t, a) => t + a.corrigir, 0) };
}

/** O próximo que falta depois deste, dando a volta; null = acabou. */
export function proximoItem(itens: readonly Item[], depoisDe: string): Item | null {
  const i = itens.findIndex(x => x.id === depoisDe);
  return [...itens.slice(i + 1), ...itens.slice(0, Math.max(0, i))].find(x => !x.aceite) || null;
}
