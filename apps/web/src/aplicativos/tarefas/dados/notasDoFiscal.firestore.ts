// As notas do Alterdata Fiscal pelo robô do servidor (Vitor, 16/11/2026: "queria ensinar o robo do servidor a pegar
// entradas, saidas e tomados e prestados da etapa de importacao"). Na mesma fila do balancete (pedidosAlterdata):
//   {status: 'pendente', tipo: 'fiscal', relatorio: entradas|saidas|tomados|prestados, codigo, empresa, competencia, ate,
//    criadoEm, criadoPor, criadoPorUid}
// O robô abre o Fiscal (Lançamentos › Notas Fiscais e Produtos, ou ISS, Receitas e Deduções), filtra a empresa e o período
// e exporta a planilha; ela volta em pedaços (pedidosAlterdata/{id}/partes/fiscal-nnn) e o resumo em arquivos.fiscal.
// O pedido só gera um relatório (não muda dado nenhum): sai também no modo desenvolvedor, como o balancete da Conferência
// saía (14/10/2026); a importação que vem depois, no modo desenvolvedor, continua só na tela.
import { robos } from '@nads/core';
import { getAuth } from 'firebase/auth';
import { addDoc as addDocBruto, collection, doc, getDocs, onSnapshot, query, runTransaction as runTransactionBruto, updateDoc as updateDocBruto, where, type Firestore } from 'firebase/firestore';
import { travar, travarPedido } from '../../../comum/disjuntorDeGravacao';
import { abrirBancoDoEntregas } from './conexaoEntregas.firestore';
import { appDoEntregas } from './driveDasFerramentas.firestore';
// o "Imitar…" do modo teste (30/11/2026): esta gravação passava por fora da trava; enquanto imita, nada grava (travaDoModoDev.ts)
const runTransaction = travarPedido(runTransactionBruto) as typeof runTransactionBruto;
const updateDoc = travar(updateDocBruto) as typeof updateDocBruto;

const addDoc = travarPedido(addDocBruto) as typeof addDocBruto;

export type RelatorioDoFiscal = 'entradas' | 'saidas' | 'tomados' | 'prestados';

/**
 * A fila do pedido (17/11/2026): quem tem o robô no PC pede na fila só dele ('pendentePc'), que o servidor ainda no robô antigo
 * não enxerga (pegava e respondia "tipo desconhecido"); os outros, na de sempre.
 */
export function statusDoPedido(): 'pendente' | 'pendentePc' {
  return roboDePcDoUsuario() ? 'pendentePc' : 'pendente';
}

/** O robô do Alterdata no PC da pessoa logada (core/robos/robosDePc: só o dono vê o botão do Fiscal), ou null. */
export function roboDePcDoUsuario(): { maquina: string; rotulo: string } | null {
  return robos.roboDePcDaConta(getAuth(appDoEntregas()).currentUser?.uid);
}

/** A conta de quem está no nads ('' sem login): a fila do robô do PC conta os pedidos do dono (filaDoPc.ts, 02/12/2026). */
export function uidDoUsuario(): string {
  return getAuth(appDoEntregas()).currentUser?.uid || '';
}

export interface PedidoDoFiscal {
  id: string;
  relatorio: RelatorioDoFiscal;
  competencia: string;
  ate: string;
  /** pendente, trabalhando, pronto, erro, cancelado */
  status: string;
  erro: string;
  pct: number;
  etapa: string;
  clique: string;
  criadoEm: string;
  /** o robô do PC já viu o pedido (recebidoEm; 19/11/2026): conectou */
  recebido: boolean;
  /** o que o robô viu nas telas do Fiscal (enquanto ele aprende as telas: os itens de cada janela) */
  diag: string[];
  /** a planilha no banco (pronto) */
  arquivo: { nome: string; partes: number } | null;
  /** o erro foi "sem movimento" (o razão da conta sem nenhum lançamento no período) */
  semMovimento?: boolean;
}

const texto = (v: unknown) => (v == null ? '' : String(v));

function banco(): Firestore {
  return abrirBancoDoEntregas(appDoEntregas());
}

function doBanco(id: string, d: Record<string, unknown>): PedidoDoFiscal {
  const and = (d.andamento || {}) as Record<string, unknown>;
  const a = ((d.arquivos || {}) as Record<string, Record<string, unknown> | undefined>).fiscal;
  return {
    id, relatorio: texto(d.relatorio) as RelatorioDoFiscal, competencia: texto(d.competencia), ate: texto(d.ate || d.competencia), status: texto(d.status),
    erro: texto(d.erro), pct: Math.max(0, Math.min(100, Number(and.pct) || 0)), etapa: texto(and.etapa), clique: texto(and.clique), criadoEm: texto(d.criadoEm), recebido: !!d.recebidoEm,
    diag: Array.isArray(d.diag) ? (d.diag as unknown[]).map(texto) : [],
    arquivo: a && a.status === 'pronto' && Number(a.partes) > 0 ? { nome: texto(a.nome), partes: Number(a.partes) } : null,
    semMovimento: d.semMovimento === true,
  };
}

/** Ouve os pedidos do Fiscal da empresa para um relatório (o mais novo primeiro). */
export function ouvirPedidosDoFiscal(codigo: number, relatorio: RelatorioDoFiscal, chegou: (l: PedidoDoFiscal[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'fiscal'), where('relatorio', '==', relatorio)),
      s => chegou(s.docs.map(x => doBanco(x.id, x.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

/** Pede ao robô a planilha do relatório no período (competencia até ate). */
export async function pedirNotasDoFiscal(o: { codigo: number; empresa: string; relatorio: RelatorioDoFiscal; competencia: string; ate: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'fiscal', relatorio: o.relatorio, codigo: o.codigo, empresa: o.empresa.slice(0, 200), competencia: o.competencia, ate: o.ate,
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

/** Tira o pedido da fila (enquanto espera ou está com o robô). */
/**
 * Cancela o pedido que o robô ainda não viu (o prazo de conectar, 19/11/2026): numa transação, só se ainda está na fila e sem o
 * recebidoEm — o robô que pegou no último instante segue. true = cancelou.
 */
export async function cancelarSeNaoConectou(id: string): Promise<boolean> {
  const u = getAuth(appDoEntregas()).currentUser;
  const ref = doc(banco(), 'pedidosAlterdata', id);
  return runTransaction(banco(), async t => {
    const s = await t.get(ref);
    const d = s.data();
    if (!d || !['pendente', 'pendentePc'].includes(String(d.status)) || d.recebidoEm) return false;
    t.update(ref, { status: 'cancelado', canceladoEm: new Date().toISOString(), canceladoPor: (u?.displayName || 'nads').slice(0, 120) });
    return true;
  });
}

export async function cancelarPedidoDoFiscal(id: string): Promise<void> {
  const u = getAuth(appDoEntregas()).currentUser;
  await updateDoc(doc(banco(), 'pedidosAlterdata', id), { status: 'cancelado', canceladoEm: new Date().toISOString(), canceladoPor: (u?.displayName || 'nads').slice(0, 120) });
}

/** A planilha que o robô subiu, juntando os pedaços. */
export async function planilhaDoFiscal(p: PedidoDoFiscal): Promise<File> {
  if (!p.arquivo) throw new Error('o pedido ainda não tem a planilha');
  const s = await getDocs(collection(banco(), 'pedidosAlterdata', p.id, 'partes'));
  const pedacos = s.docs.filter(x => x.id.startsWith('fiscal-')).sort((a, b) => a.id.localeCompare(b.id)).map(x => texto(x.data().dados));
  if (pedacos.length !== p.arquivo.partes) throw new Error('faltam pedaços da planilha (' + pedacos.length + ' de ' + p.arquivo.partes + ')');
  const bin = atob(pedacos.join('').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], p.arquivo.nome, { type: 'application/vnd.ms-excel' });
}

// ---------- o razão de uma conta do Contábil (17/11/2026, o caminho que o Vitor gravou: Consultas › Lançamentos, a empresa, a
// conta, o período, Imprimir › Exportar para excel) ----------
// {status: 'pendente', tipo: 'razaoConta', codigo, empresa, conta, competencia, ate, criadoEm, criadoPor, criadoPorUid}: o robô
// do PC do dono puxa e a planilha volta em partes/fiscal-nnn, como a do Fiscal. Na Importação, entra na linha "Razão" do banco.
export interface PedidoDoRazaoDaConta extends PedidoDoFiscal { conta: string }

export function ouvirRazoesDaConta(codigo: number, chegou: (l: PedidoDoRazaoDaConta[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'razaoConta')),
      s => chegou(s.docs.map(x => ({ ...doBanco(x.id, x.data()), conta: texto(x.data().conta) })).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirRazaoDaConta(o: { codigo: number; empresa: string; conta: string; competencia: string; ate: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.conta.slice(0, 30), competencia: o.competencia, ate: o.ate,
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

/**
 * Corrigir só o histórico de um lançamento (09/12/2026, Vitor, na 287: as férias de 09 lançadas em 02/10 com "<09/2026>" que a
 * guia de 10 pagou). É o "editarDebito" do robô com a mesma devedora: a consulta da conta (a credora, que nunca muda) no mês da
 * data, a pesquisa pelo nome, e o lançamento de data, valor e contas iguais; só o texto do histórico muda. A trava do nome
 * (contrapartidaNome) confere que a devedora continua a mesma conta.
 */
export async function pedirHistoricoNovo(o: { codigo: number; empresa: string; conta: string; mes: string; data: string; valor: string; debito: string; historico: string; pesquisa: string; nomeDaDevedora: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.conta.slice(0, 30), competencia: o.mes, ate: o.mes,
    ...(o.pesquisa ? { pesquisa: o.pesquisa.slice(0, 60) } : {}), ...(o.nomeDaDevedora ? { contrapartidaNome: o.nomeDaDevedora.slice(0, 40) } : {}),
    lancamento: { acao: 'editarDebito', valor: o.valor, data: o.data, debito: o.debito, debitoAntes: o.debito, historico: o.historico.slice(0, 200) },
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

/**
 * Um lançamento novo pelo robô (09/12/2026, Vitor, na 66: "corrige a 66, pode corrigir"; o GILRAT que faltou na provisão e o IRRF
 * e os encargos do DARF). É o "inserir" do robô: a consulta da conta (uma das duas do lançamento) no mês da data e o lançamento novo
 * sempre no lote MOVIMENTO [ano] que já existe (o robô procura o lote; nunca cria).
 */
export async function pedirLancamentoNovo(o: { codigo: number; empresa: string; conta: string; data: string; valor: string; debito: string; credito: string; historico: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  const mes = o.data.slice(6, 10) + '-' + o.data.slice(3, 5);
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.conta.slice(0, 30), competencia: mes, ate: mes,
    lancamento: { acao: 'inserir', data: o.data, valor: o.valor, debito: o.debito, credito: o.credito, historico: o.historico.slice(0, 200) },
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

/**
 * Trocar a devedora de um pagamento do banco (09/12/2026, Vitor, na 66: o DARF de 31/03 lançado a débito do Caixa). É o
 * "editarDebito" do robô: a consulta do banco (a credora, que nunca muda) no mês da data e o lançamento de data, valor, devedora
 * antiga e o banco; só a devedora troca. A trava do nome (contrapartidaNome): a devedora nova no Alterdata tem de ter este pedaço.
 */
export async function pedirTrocaDaDevedora(o: { codigo: number; empresa: string; banco: string; data: string; valor: string; debitoAntes: string; debito: string; nomeDaDevedora: string; historico?: string; simular?: boolean; total?: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  const mes = o.data.slice(6, 10) + '-' + o.data.slice(3, 5);
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.banco.slice(0, 30), competencia: mes, ate: mes,
    ...(o.nomeDaDevedora ? { contrapartidaNome: o.nomeDaDevedora.slice(0, 40) } : {}),
    // a pesquisa pelo valor (como na rotina do DAS): sem ela, o robô só abre as 12 primeiras linhas do mês do banco (09/12/2026, a 66:
    // o PIX de 31/03 ficou de fora e veio "não achei na consulta o lançamento")
    // no múltiplo (14/12/2026), o total: a linha do banco mostra o total, e o robô vê que a pesquisa é outro valor e procura a partida dentro
    pesquisa: comMilhar(o.total?.trim() || o.valor).slice(0, 60),
    // o histórico escrito (14/12/2026: o pagamento a fornecedor, "Pagamento de título nº 354/1 - ..."); o robô limpa o histórico padrão e cola
    lancamento: { acao: 'editarDebito', valor: o.valor, data: o.data, debito: o.debito, debitoAntes: o.debitoAntes, ...(o.historico ? { historico: o.historico.slice(0, 200) } : {}), ...(o.simular ? { simular: true } : {}) },
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

/** o valor com o ponto do milhar, como a Localização avançada do Alterdata mostra ("5062,64" → "5.062,64") */
const comMilhar = (v: string) => (v.includes('.') ? v : v.replace(/\B(?=(\d{3})+,)/g, '.'));

/** os campos de todo pedido do robô (quem pediu e quando) */
function quemPede() {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  return { criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid };
}

/**
 * O "Alterar o valor" do pagamento do banco (09/12/2026, Vitor, a regra da multa e juros: "D: Multa e Juros, C: Banco (alterando a
 * diferença no lançamento pro saldo bater)"): o lançamento D imposto / C banco passa ao valor da guia sem a multa e os juros; a soma com
 * o lançamento novo da multa dá o extrato, e o saldo do banco não muda. O robô só grava se a credora tiver o pedaço do nome pedido.
 */
export async function pedirValorNovo(o: { codigo: number; empresa: string; banco: string; data: string; valor: string; valorNovo: string; debito: string; nomeDoBanco: string }): Promise<string> {
  const quem = quemPede();
  const mes = o.data.slice(6, 10) + '-' + o.data.slice(3, 5);
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.banco.slice(0, 30), competencia: mes, ate: mes,
    contrapartidaNome: o.nomeDoBanco.slice(0, 40), pesquisa: comMilhar(o.valor).slice(0, 60),
    lancamento: { acao: 'editarValor', valor: o.valor, valorNovo: o.valorNovo, debito: o.debito, credito: o.banco },
    ...quem,
  });
  return r.id;
}

/**
 * O "Dividir o pagamento" (09/12/2026, o Vitor: "duplo clique no lançamento e altere"; a 49, o DARF de 374,25 com PIS e COFINS na
 * mesma guia): o lançamento D devedora / C banco vira um múltiplo com o banco igual e as devedoras pedidas, que somam o total. Vai como
 * "editarDebito" com itens (a regra do banco já aceita); o robô do PC faz o "dividirPartida" e só grava se a soma fechar.
 */
export async function pedirDivisao(o: { codigo: number; empresa: string; banco: string; data: string; valor: string; debitoAntes: string; partes: { debito: string; valor: string }[] }): Promise<string> {
  const quem = quemPede();
  const mes = o.data.slice(6, 10) + '-' + o.data.slice(3, 5);
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.banco.slice(0, 30), competencia: mes, ate: mes,
    pesquisa: comMilhar(o.valor).slice(0, 60),
    lancamento: { acao: 'editarDebito', valor: o.valor, data: o.data, debitoAntes: o.debitoAntes, itens: o.partes.map(x => ({ debito: x.debito, valor: x.valor })) },
    ...quem,
  });
  return r.id;
}

/**
 * O F7 de um grupo que zera (09/12/2026, Vitor: "ao finalizar a conta, voltar dando F7 nos zerados"): a consulta da conta nos meses
 * do grupo, com a pesquisa que deixa só as linhas dele (o nads conferiu no razão), e o "conciliar" do robô (marca todas, F7, Sim).
 */
export async function pedirF7(o: { codigo: number; empresa: string; conta: string; de: string; ate: string; pesquisa: string; itens?: { data: string; valor: string; lado: 'D' | 'C'; linha: number; pesquisa?: string; status: string }[]; todas?: { data: string; valor: string; lado: 'D' | 'C'; status: string }[]; conciliadas?: { data: string; valor: string; lado: 'D' | 'C'; status: string }[] }): Promise<string> {
  const quem = quemPede();
  // sem itens, vão todas as linhas que a consulta mostra, com o status do razão: a fila recusa se alguma já está conciliada (09/12/2026)
  if (!o.itens && !(o.todas && o.todas.length)) throw new Error('Sem o status da conciliação das linhas: puxe o razão de novo antes do F7.');
  // com itens, o F7 linha a linha (09/12/2026, o Vitor: "pesquisa valor por valor, seleciona o lançamento, aperta F7"): sem a pesquisa do grupo
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.conta.slice(0, 30), competencia: o.de, ate: o.ate,
    // as conciliadas (10/12/2026): as outras linhas do grupo, já com F7, só para a fila conferir que o grupo inteiro zera
    ...(o.itens ? { lancamento: { acao: 'conciliar', itens: o.itens, ...(o.conciliadas && o.conciliadas.length ? { conciliadas: o.conciliadas } : {}) } } : { pesquisa: o.pesquisa.slice(0, 60), lancamento: { acao: 'conciliar', itens: o.todas } }),
    ...quem,
  });
  return r.id;
}

/**
 * A contrapartida em lote (11/12/2026, a 66: os depósitos da PagBank lançados contra o Caixa): a consulta da conta no período com a
 * pesquisa, e o Ajustes em bloco › Contrapartida em todas as linhas dela. O lado da conta consultada (o banco) não muda.
 */
export async function pedirContrapartidaEmLote(o: { codigo: number; empresa: string; conta: string; de: string; ate: string; pesquisa: string; contrapartida: string; nome: string }): Promise<string> {
  const quem = quemPede();
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.conta.slice(0, 30), competencia: o.de, ate: o.ate,
    pesquisa: o.pesquisa.slice(0, 60), contrapartida: o.contrapartida, contrapartidaNome: o.nome.slice(0, 40),
    ...quem,
  });
  return r.id;
}

/** O "Excluir" de um lançamento (09/12/2026, Vitor: "corrige tudo"): o que bate na data, no valor, no débito e no crédito. */
export async function pedirExclusao(o: { codigo: number; empresa: string; data: string; valor: string; debito: string; credito: string }): Promise<string> {
  const quem = quemPede();
  const mes = o.data.slice(6, 10) + '-' + o.data.slice(3, 5);
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'razaoConta', codigo: o.codigo, empresa: o.empresa.slice(0, 200), conta: o.credito.slice(0, 30), competencia: mes, ate: mes,
    pesquisa: comMilhar(o.valor).slice(0, 60),
    lancamento: { acao: 'excluir', data: o.data, valor: o.valor, debito: o.debito, credito: o.credito },
    ...quem,
  });
  return r.id;
}

// ---------- o Balancete Dinâmico do período (17/11/2026, o caminho que o Vitor gravou: Consultas › Balancete Dinâmico, a empresa,
// o período inteiro numa consulta, Saldo por mês, Ocultar contas sem movimento, Exportar › Gravar › Salvar) ----------
// {status, tipo: 'balanceteDinamico', codigo, empresa, competencia, ate, criadoEm, criadoPor, criadoPorUid}: a planilha volta em
// partes/fiscal-nnn e entra como o balancete dinâmico da Tarefa.
export function ouvirDinamicos(codigo: number, chegou: (l: PedidoDoFiscal[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'balanceteDinamico')),
      s => chegou(s.docs.map(x => doBanco(x.id, x.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirDinamico(o: { codigo: number; empresa: string; competencia: string; ate: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'balanceteDinamico', codigo: o.codigo, empresa: o.empresa.slice(0, 200), competencia: o.competencia, ate: o.ate,
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

// o Balancete (Livros e Relatórios) do período, com o Salvar da visualização (17/11/2026, o caminho que o Vitor gravou): o mesmo
// balancete normal que a Conferência importa; por enquanto só no modo desenvolvedor, na Importação, com o robô do PC do Vitor
export function ouvirBalancetesDoPeriodo(codigo: number, chegou: (l: PedidoDoFiscal[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'balancetePeriodo')),
      s => chegou(s.docs.map(x => doBanco(x.id, x.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirBalancetePeriodo(o: { codigo: number; empresa: string; competencia: string; ate: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: statusDoPedido(), tipo: 'balancetePeriodo', codigo: o.codigo, empresa: o.empresa.slice(0, 200), competencia: o.competencia, ate: o.ate,
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

/** O estado que o robô do PC publica em robo/alterdata (maquinas.<pc>): o Contábil, o Fiscal e quando falou por último. */
export function ouvirMaquinaDoPc(maquina: string, chegou: (m: { contabil: string; fiscal: string; em: string } | null) => void): () => void {
  try {
    return onSnapshot(doc(banco(), 'robo', 'alterdata'), s => {
      const x = (((s.data() || {}).maquinas || {}) as Record<string, Record<string, unknown>>)[maquina] || {};
      chegou({ contabil: String(x.contabil || ''), fiscal: String(x.fiscal || ''), em: String(x.em || '') });
    }, () => chegou(null));
  } catch { chegou(null); return () => {}; }
}

// ---------- os lançamentos do SCI (27/11/2026, o caminho que o Vitor ensinou no SCI: Lançamentos › Contábeis, a lupa, Retirar
// filtro, Impressão de campos da consulta, Excel) ----------
// {status: 'pendentePc', tipo: 'sciLancamentos', codigo, empresa, competencia (MM/AAAA do SCI; 00 = o ano todo; 00/0000 = tudo),
//  criadoEm, criadoPor, criadoPorUid}: só o robô do PC do dono (o SCI está lá); a planilha volta em partes/fiscal-nnn e entra
//  na Contabilização do minimum.
/** o que o robô puxa do SCI: os lançamentos (a consulta) ou o balancete (27/11/2026) */
export type TipoDoSci = 'sciLancamentos' | 'sciBalancete';

export function ouvirLancamentosDoSci(codigo: number, chegou: (l: PedidoDoFiscal[]) => void, falhou: (e: Error) => void, tipo: TipoDoSci = 'sciLancamentos'): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', tipo)),
      s => chegou(s.docs.map(x => doBanco(x.id, x.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirLancamentosDoSci(o: { codigo: number; empresa: string; competencia: string; tipo?: TipoDoSci }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  if (!roboDePcDoUsuario()) throw new Error('O SCI só é puxado pelo robô do PC de quem tem o robô.');
  if (!/^(0\d|1[0-2])\/\d{4}$/.test(o.competencia)) throw new Error('A competência do SCI é MM/AAAA (00 = o ano todo).');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: 'pendentePc', tipo: o.tipo || 'sciLancamentos', codigo: o.codigo, empresa: o.empresa.slice(0, 200), competencia: o.competencia,
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

// Excluir no SCI pelo minimum (27/11/2026, o Vitor: um lançamento excluído no nads sai do SCI pela chave na coluna Lote):
// pedidosAlterdata {status:'pendentePc', tipo:'sciExcluir', codigo, empresa, lote, chave ('' = o lote inteiro), criadoEm, criadoPor,
// criadoPorUid}. Só o robô do PC do dono (o SCI está lá). Com a chave, a lixeira verde (sem senha); sem ela, a vermelha, e a senha de
// segurança quem digita é a pessoa, no SCI do PC: nenhuma senha vai no pedido.
export interface PedidoDeExcluirNoSci {
  id: string;
  status: string;
  erro: string;
  pct: number;
  etapa: string;
  criadoEm: string;
  recebido: boolean;
  lote: string;
  chave: string;
  /** o ano do lote (AAAA): o robô abre a consulta do SCI só nele ('' = todos, 00/0000) */
  ano: string;
}

export function ouvirExclusoesNoSci(codigo: number, chegou: (l: PedidoDeExcluirNoSci[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'sciExcluir')),
      s => chegou(s.docs.map(x => {
        const d = x.data();
        const and = (d.andamento || {}) as Record<string, unknown>;
        return {
          id: x.id, status: texto(d.status), erro: texto(d.erro), pct: Math.max(0, Math.min(100, Number(and.pct) || 0)), etapa: texto(and.etapa),
          criadoEm: texto(d.criadoEm), recebido: !!d.recebidoEm, lote: texto(d.lote), chave: texto(d.chave), ano: texto(d.ano),
        };
      }).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirExclusaoNoSci(o: { codigo: number; empresa: string; lote: string; chave: string; ano: string }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  if (!roboDePcDoUsuario()) throw new Error('O SCI só é mexido pelo robô do PC de quem tem o robô.');
  if (!/^M[0-9A-Z]{6,9}$/.test(o.lote) || (o.chave && !/^M[0-9A-Z]{6}\d{3}$/.test(o.chave)) || !/^(\d{4})?$/.test(o.ano)) throw new Error('Esse lote não é do minimum.');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: 'pendentePc', tipo: 'sciExcluir', codigo: o.codigo, empresa: o.empresa.slice(0, 200), lote: o.lote, chave: o.chave, ano: o.ano,
    criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
  });
  return r.id;
}

// ---------- a Conferência INSS por Funcionário do DP (10/12/2026, o "PESQUISAR INSS POR FUNCIONARIO" que o Vitor gravou) ----------
// {status: 'pendentePc', tipo: 'inssFuncionarioDp', codigo, empresa, competencia, ate (= competencia)}: o robô do PC do dono abre o DP,
// eSocial › Conferências eSocial (Pré-fechamento) › Relatórios › Conferência INSS por Funcionário e exporta em "Xlsx Dados Arquivo";
// a planilha volta em partes/inss-nnn. Só gera o relatório: não grava nada no DP.
export interface PedidoDoInssPorFuncionario { id: string; competencia: string; status: string; erro: string; etapa: string; criadoEm: string; arquivo: { nome: string; partes: number } | null }

export function ouvirInssPorFuncionario(codigo: number, chegou: (l: PedidoDoInssPorFuncionario[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'inssFuncionarioDp')),
      s => chegou(s.docs.map(x => {
        const d = x.data();
        const a = ((d.arquivos || {}) as Record<string, Record<string, unknown> | undefined>).inss;
        return { id: x.id, competencia: texto(d.competencia), status: texto(d.status), erro: texto(d.erro), etapa: texto(((d.andamento || {}) as Record<string, unknown>).etapa), criadoEm: texto(d.criadoEm),
          arquivo: a && a.status === 'pronto' && Number(a.partes) > 0 ? { nome: texto(a.nome), partes: Number(a.partes) } : null };
      }).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirInssPorFuncionario(o: { codigo: number; empresa: string; competencia: string }): Promise<string> {
  const quem = quemPede();
  // o DP só existe no PC (como o TRCT): sempre pendentePc
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: 'pendentePc', tipo: 'inssFuncionarioDp', codigo: o.codigo, empresa: o.empresa.slice(0, 200), competencia: o.competencia, ate: o.competencia, ...quem,
  });
  return r.id;
}

export async function planilhaDoInssPorFuncionario(p: PedidoDoInssPorFuncionario): Promise<ArrayBuffer> {
  if (!p.arquivo) throw new Error('o pedido ainda não tem a planilha');
  const s = await getDocs(collection(banco(), 'pedidosAlterdata', p.id, 'partes'));
  const pedacos = s.docs.filter(x => x.id.startsWith('inss-')).sort((a, b) => a.id.localeCompare(b.id)).map(x => texto(x.data().dados));
  if (pedacos.length !== p.arquivo.partes) throw new Error('faltam pedaços da planilha (' + pedacos.length + ' de ' + p.arquivo.partes + ')');
  const bin = atob(pedacos.join('').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

// ---------- os recibos de férias do DP (10/12/2026, o "PUXAR RELATORIO DE FERIAS" que o Vitor gravou) ----------
// {status: 'pendentePc', tipo: 'feriasDp', codigo, empresa, competencia, ate}: o robô do PC do dono abre o DP, Férias › Relatórios de
// Férias › Recibo, as férias iniciadas no período (de todos, os demitidos também) e exporta em "Xlsx Dados Arquivo"; a planilha volta
// em partes/ferias-nnn. Só gera o relatório: não grava nada no DP.
export interface PedidoDasFerias { id: string; competencia: string; ate: string; status: string; erro: string; etapa: string; criadoEm: string; arquivo: { nome: string; partes: number } | null }

export function ouvirFeriasDoDp(codigo: number, chegou: (l: PedidoDasFerias[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'feriasDp')),
      s => chegou(s.docs.map(x => {
        const d = x.data();
        const a = ((d.arquivos || {}) as Record<string, Record<string, unknown> | undefined>).ferias;
        return { id: x.id, competencia: texto(d.competencia), ate: texto(d.ate), status: texto(d.status), erro: texto(d.erro), etapa: texto(((d.andamento || {}) as Record<string, unknown>).etapa), criadoEm: texto(d.criadoEm),
          arquivo: a && a.status === 'pronto' && Number(a.partes) > 0 ? { nome: texto(a.nome), partes: Number(a.partes) } : null };
      }).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirFeriasDoDp(o: { codigo: number; empresa: string; competencia: string; ate: string }): Promise<string> {
  if (o.ate < o.competencia) throw new Error('O fim do período vem antes do começo.');
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: 'pendentePc', tipo: 'feriasDp', codigo: o.codigo, empresa: o.empresa.slice(0, 200), competencia: o.competencia, ate: o.ate, ...quemPede(),
  });
  return r.id;
}

export async function planilhaDasFerias(p: PedidoDasFerias): Promise<ArrayBuffer> {
  if (!p.arquivo) throw new Error('o pedido ainda não tem a planilha');
  const s = await getDocs(collection(banco(), 'pedidosAlterdata', p.id, 'partes'));
  const pedacos = s.docs.filter(x => x.id.startsWith('ferias-')).sort((a, b) => a.id.localeCompare(b.id)).map(x => texto(x.data().dados));
  if (pedacos.length !== p.arquivo.partes) throw new Error('faltam pedaços da planilha (' + pedacos.length + ' de ' + p.arquivo.partes + ')');
  const bin = atob(pedacos.join('').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

// ---------- a folha de pagamento do DP (10/12/2026, o "PUXAR FOLHA DE PAGAMENTO DO DP" que o Vitor gravou) ----------
// {status: 'pendentePc', tipo: 'folhaDp', codigo, empresa, competencia, ate = competencia}: o robô do PC do dono abre o DP, Folha ›
// Relatórios da Folha e Adiantamento › Folha de Pagamento › Folha do mês e exporta em "XLS Relatório Arquivo"; a planilha volta em
// partes/folha-nnn. Só gera o relatório: não grava nada no DP. O pedido e a planilha têm o mesmo jeito dos das férias.
export type PedidoDaFolha = PedidoDasFerias;

export function ouvirFolhaDoDp(codigo: number, chegou: (l: PedidoDaFolha[]) => void, falhou: (e: Error) => void): () => void {
  const auth = getAuth(appDoEntregas());
  let parar = () => {};
  let parado = false;
  auth.authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(query(collection(banco(), 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'folhaDp')),
      s => chegou(s.docs.map(x => {
        const d = x.data();
        const a = ((d.arquivos || {}) as Record<string, Record<string, unknown> | undefined>).folha;
        return { id: x.id, competencia: texto(d.competencia), ate: texto(d.ate), status: texto(d.status), erro: texto(d.erro), etapa: texto(((d.andamento || {}) as Record<string, unknown>).etapa), criadoEm: texto(d.criadoEm),
          arquivo: a && a.status === 'pronto' && Number(a.partes) > 0 ? { nome: texto(a.nome), partes: Number(a.partes) } : null };
      }).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))), falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

export async function pedirFolhaDoDp(o: { codigo: number; empresa: string; competencia: string }): Promise<string> {
  const r = await addDoc(collection(banco(), 'pedidosAlterdata'), {
    status: 'pendentePc', tipo: 'folhaDp', codigo: o.codigo, empresa: o.empresa.slice(0, 200), competencia: o.competencia, ate: o.competencia, ...quemPede(),
  });
  return r.id;
}

export async function planilhaDaFolha(p: PedidoDaFolha): Promise<ArrayBuffer> {
  if (!p.arquivo) throw new Error('o pedido ainda não tem a planilha');
  const s = await getDocs(collection(banco(), 'pedidosAlterdata', p.id, 'partes'));
  const pedacos = s.docs.filter(x => x.id.startsWith('folha-')).sort((a, b) => a.id.localeCompare(b.id)).map(x => texto(x.data().dados));
  if (pedacos.length !== p.arquivo.partes) throw new Error('faltam pedaços da planilha (' + pedacos.length + ' de ' + p.arquivo.partes + ')');
  const bin = atob(pedacos.join('').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
