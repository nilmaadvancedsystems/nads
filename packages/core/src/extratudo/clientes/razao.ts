// O razão da conta do cliente na etapa Clientes (Vitor, 06/10/2026): a pessoa importa o razão da conciliação do
// Alterdata e o nads acha as notas que o pagamento não fechou, para irem na relação para o cliente com o número.
// Cada nota: o que foi vendido (as linhas de venda com o número dela) menos o que foi recebido (os recebimentos que
// citam o número). O mesmo recebimento lançado em duas contas no mesmo dia (Caixa e Banco) conta uma vez só e aparece
// como duplicidade. As devoluções abatem o saldo, mas não dizem de qual nota são. Vale o que foi lançado até o fim do mês.
import { cnpjsComLetrasNoTexto, normalizarTexto, reais } from '../../formatos';
import { naOrdemDasDatas, type LancamentoDoRazao, type RazaoDaConta } from '../../tarefas/regras/razao';
import { mesmoNomeDeCliente } from '../creditor/regras/clientes';

/** Uma nota de venda do cliente no razão: vendido, recebido e o que ficou em aberto (positivo = o cliente deve). */
export interface NotaDoCliente {
  nf: string; data: string; vendido: number; recebido: number; aberto: number;
  /** as parcelas (duplicatas) já recebidas desta nota: a data e o valor (para a sugestão de baixa achar as que faltam) */
  pagos?: { data: string; valor: number }[];
}

export interface DevolucaoDoCliente { nf: string; data: string; valor: number; notas: string[] }

/** O mesmo recebimento lançado mais de uma vez (no mesmo dia, mesmo valor, em contas diferentes). */
export interface RecebimentoDuplicado { nf: string; data: string; valor: number; contas: string[] }

export interface RazaoConferido {
  /** as notas em aberto (o pagamento não fechou), da mais antiga para a mais nova */
  emAberto: NotaDoCliente[];
  /** as notas recebidas a mais (sem contar a duplicidade) */
  aMais: NotaDoCliente[];
  devolucoes: DevolucaoDoCliente[];
  duplicados: RecebimentoDuplicado[];
  /** recebimentos que citam uma nota que não está no razão (vendida antes do começo dele) ou nenhuma */
  semNota: { data: string; valor: number; historico: string; conta: string }[];
  /**
   * o saldo anterior (antes do primeiro lançamento; positivo = devedor) e os recebimentos sem nota que o pagaram (Vitor,
   * 15/10/2026: "às vezes é apenas o pagamento zerando o saldo anterior… então não está avulso")
   */
  anterior: number;
  pagaAnterior: { data: string; valor: number; historico: string; conta: string }[];
  /** os nomes dos participantes nos históricos (a quem as notas e os recebimentos se referem) */
  participantes: string[];
  /** o saldo no fim do mês pelo que foi achado (positivo = devedor) */
  saldo: number;
  /** o saldo da coluna Saldo do razão no fim do mês (positivo = devedor); null = sem lançamento até lá */
  saldoDoRazao: number | null;
}

const centavos = (n: number) => Math.round(n * 100) / 100 || 0;
const zero = (n: number) => Math.abs(n) < 0.005;

/** O CNPJ com letras vira 14 zeros: aqui ele é só o separador entre a nota e o nome, e as expressões abaixo leem número. */
const cnpjComoNumero = (h: string) => cnpjsComLetrasNoTexto(h).reverse().reduce((t, c) => t.slice(0, c.inicio) + '0'.repeat(14) + t.slice(c.fim), h);

/**
 * O número da nota no histórico do Alterdata: "… - 9078-05455270000100-NOME" (venda e devolução). A nota de serviço vem
 * com os zeros na frente ("Nota Fiscal nº - 000000000000123-11222333000144-…"): fica "123" (Vitor, 15/10/2026: o razão do
 * cliente com nota de serviço dava "nenhuma nota em aberto").
 */
function nfDoHistorico(h: string): string | null {
  // o CNPJ depois da nota vem só com os números ("…-11222333000144") ou com a barra e o traço ("…-11222333/0001-44");
  // o CPF, só com os números ou pontuado ("…-123.456.789-09")
  const t = cnpjComoNumero(h);
  const n = (NOTA_APOS_TRACO.exec(t) ?? NOTA_APOS_NF.exec(t))?.[1];
  return n ? n.replace(/^0+(?=\d)/, '') : null;
}

const DOCUMENTO = String.raw`(?:\d{11,14}\b|\d{2}\.?\d{3}\.?\d{3}\/\d{4}-\d{2}\b|\d{3}\.?\d{3}\.?\d{3}-\d{2}\b)`;
const NOTA_APOS_TRACO = new RegExp(String.raw`-\s*(\d{1,15})-` + DOCUMENTO);
/** "confome NF nº 520-CNPJ-NOME" e "conf NF-e ? 12533-CNPJ", sem o traço antes do número (29/12/2026: a venda da 358 não era lida). */
const NOTA_APOS_NF = new RegExp(String.raw`\b(?:nf(?:-?e)?|nota\s+fiscal(?:\s+eletr[oô]nica)?)\s*(?:n[º°o]\.?|n\.|\?)?\s*[:.]?\s*(\d{1,15})-` + DOCUMENTO, 'i');

/** A nota de 1 ou 2 números logo depois de "clientes" ou "fornecedor" ("… 45 - ACME", "… 45 -DUP.001"); a data "12/2026" não é (28/12/2026). */
const NOTA_CURTA = String.raw`\s+(\d{1,2})(?=\s*(?:-(?!\d{1,2}-\d{2,4})|$)|\/\d{1,3}(?![\d/]))`;
const notaCurta = (antes: string, h: string) => new RegExp(antes + NOTA_CURTA, 'i').exec(h)?.[1].replace(/^0+(?=\d)/, '') ?? null;

/** O número da nota no recebimento: "Recebimento de clientes 9078 -DUP.001", "… 9242/002 - NOME". */
function nfDoRecebimento(h: string): string | null {
  // com os zeros na frente, como a nota de serviço: tem de dar o mesmo número que o da venda
  return notaCurta(String.raw`receb\w*\s+de\s+clientes?`, h) ?? /receb\w*\s+de\s+clientes?\D*?(\d{3,15})/i.exec(h)?.[1].replace(/^0+(?=\d)/, '') ?? null;
}

/** O número da nota no pagamento ao fornecedor: "Pagamento a fornecedores 9078 …", "Pagto fornecedor 9242/002"; senão, o do histórico da nota. */
function nfDoPagamento(h: string): string | null {
  return notaCurta(String.raw`pag\w*\.?\s+(?:a\s+|de\s+|ao\s+)?fornecedor\w*`, h) ?? /pag\w*\.?\s+(?:a\s+|de\s+|ao\s+)?fornecedor\w*\D*?(\d{3,15})/i.exec(h)?.[1].replace(/^0+(?=\d)/, '') ?? nfDoHistorico(h);
}

/** As notas de um recebimento de várias ("Recebimento de clientes 544, 546-CNPJ-NOME"); [] = uma só. */
function notasDoMesmoRecebimento(h: string): string[] {
  const m = /(?:receb\w*\s+de\s+clientes?|pag\w*\.?\s+(?:a\s+|de\s+|ao\s+)?fornecedor\w*)\s+((?:\d{1,15}\s*,\s*)+\d{1,15})\s*(?:-|$)/i.exec(h);
  return m ? m[1].split(',').map(n => n.trim().replace(/^0+(?=\d)/, '')) : [];
}

/** O F7 do Alterdata, pela coluna "Status conciliação" ("Conciliação manual"; "Não conciliado" não é). */
const estaConciliado = (l: LancamentoDoRazao) => normalizarTexto(l.conciliacao || '').startsWith('concilia');

/** A duplicata do recebimento: "… -DUP.002", "… 9242/002"; '' = o histórico não diz. */
function parcelaDoRecebimento(h: string): string {
  const p = /\bdup(?:licata)?\D{0,3}(\d+)/i.exec(h)?.[1] ?? /\d{3,15}\s*\/\s*(\d{1,3})\b/.exec(h)?.[1]
    // a nota de 1 ou 2 números ("… clientes 45/002"), não a data
    ?? /(?:clientes?|fornecedor\w*)\s+\d{1,2}\/(\d{1,3})(?![\d/])/i.exec(h)?.[1] ?? '';
  return p.replace(/^0+(?=\d)/, '');
}

const chaveDoRecebimento = (nf: string | null, l: Pick<LancamentoDoRazao, 'historico' | 'data' | 'valor'>) => (nf || l.historico) + '|' + l.data + '|' + Math.abs(l.valor);

/**
 * De que lado é a conta (Vitor, 07/10/2026: Fornecedores é "a mesma coisa que o Clientes", com o devedor no lugar do
 * credor). No razão do Alterdata o crédito é positivo: no cliente, a venda é débito e o recebimento crédito; no
 * fornecedor, a compra é crédito e o pagamento débito. Por isso o fornecedor é o cliente com o sinal trocado.
 */
export type LadoDaConta = 'clientes' | 'fornecedores';
const sinalDo = (lado: LadoDaConta) => (lado === 'clientes' ? 1 : -1);

/** As notas citadas numa devolução ("//NF: 7811,7952,8535"). */
function notasCitadas(h: string): string[] {
  const m = /NF:\s*([\d,\s]+)/i.exec(h.split('//').slice(1).join('//'));
  return m ? m[1].split(/[,\s]+/).filter(Boolean) : [];
}

type Tipo = 'venda' | 'recebimento' | 'devolucao' | 'outro';

/**
 * O débito que desfaz um recebimento (cheque devolvido, estorno) e a nota que ele cita ('' = nenhuma ou não é desses). Juros,
 * ajuste e despesa do banco não desfazem (28/12/2026).
 */
function notaDoDesfeito(h: string, lado: LadoDaConta): string {
  if (!/estorn|cheques?\s+(?:\S+\s+){0,2}?(?:devolvid|sem\s+(?:fundo|provis))/i.test(h) || /juros|multa|desconto|tarifa|taxa|despesa|ajuste/i.test(h)) return '';
  const citada = /\b(?:nf(?:-?e)?|nota(?:\s+fiscal)?)\b\s*(?:n[º°o]?\.?\s*)?[:.]?\s*(\d{1,15})\b/i.exec(h)?.[1].replace(/^0+(?=\d)/, '');
  return citada ?? (lado === 'clientes' ? nfDoRecebimento(h) : nfDoPagamento(h)) ?? '';
}

function tipoDe(l: LancamentoDoRazao, lado: LadoDaConta): Tipo {
  if (/devolu/i.test(l.historico)) return 'devolucao';
  // no fornecedor: todo débito é pagamento; o crédito com o número da nota é a compra
  if (lado === 'fornecedores') return l.valor < 0 ? 'recebimento' : nfDoHistorico(l.historico) ? 'venda' : 'outro';
  // todo crédito na conta do cliente que não é devolução é pagamento (o "Recebimento de clientes" e também a
  // transferência ou o Pix solto, sem a nota: aparecem como "Apenas pagamento"; Vitor, 07/10/2026)
  if (l.valor > 0) return 'recebimento';
  // o débito com a nota: a venda — a de mercadoria ("venda" no histórico) e a de serviço ("Pelos Serviços Prestados conf.
  // Nota Fiscal nº…", com a contrapartida "Venda de Serviços"; Vitor, 15/10/2026)
  if (l.valor < 0 && (/venda/i.test(l.historico) || /venda/i.test(l.nomeContrapartida || '') || !!nfDoHistorico(l.historico))) return 'venda';
  return 'outro';
}

/**
 * O nome do participante no histórico (Vitor, 15/10/2026: "não olhe pelo saldo, olhe pelo nome do participante nas
 * descrições das notas"): depois do CNPJ/CPF da nota ("…nº - 609-13179251/0001-27-NOME"), no recebimento ("Recebimento de
 * clientes 607 - NOME") e no pagamento ("Pagto. de NOME").
 */
export function participanteDoHistorico(h: string): string | null {
  const limpo = (s: string | undefined) => {
    const n = (s || '').replace(/\s+/g, ' ').trim();
    return /[a-z]{3}/i.test(n) && !/^dup\b/i.test(n) ? n : null;
  };
  const doc = /(?:^|[\s-])\d{1,15}-(?:\d{11,14}|\d{2}\.?\d{3}\.?\d{3}\/\d{4}-\d{2}|\d{3}\.?\d{3}\.?\d{3}-\d{2})-\s*(.+)$/.exec(cnpjComoNumero(h))?.[1];
  if (limpo(doc)) return limpo(doc);
  const rec = /receb\w*\s+de\s+clientes?\s+[\w/.]+\s*-\s*(.+)$/i.exec(h)?.[1];
  if (limpo(rec)) return limpo(rec);
  return limpo(/\bpagto\.?\s+de\s+(.+)$/i.exec(h)?.[1]);
}

/** Os participantes do razão (sem repetir o mesmo nome). */
function participantesDoRazao(ls: readonly LancamentoDoRazao[]): string[] {
  const nomes: string[] = [];
  for (const l of ls) {
    const p = participanteDoHistorico(l.historico);
    if (p && !nomes.some(n => mesmoNomeDeCliente(n, p))) nomes.push(p);
  }
  return nomes.slice(0, 10);
}

/**
 * O razão é de outra conta? Pelos participantes: nenhum deles é o da conta (o nome do balancete). Sem participante no
 * razão, não dá para saber (null). Devolve o nome que apareceu (para o aviso).
 */
export function participanteDeOutraConta(participantes: readonly string[] | undefined, nomeDaConta: string): string | null {
  if (!participantes?.length || !nomeDaConta.trim()) return null;
  return participantes.some(p => mesmoNomeDeCliente(p, nomeDaConta)) ? null : participantes[0];
}

/**
 * As duplicatas citadas em cada recebimento (a mesma nota, dia e valor), com '' para o que não cita nenhuma: só com duas ou mais
 * diferentes e todos citando é que não são cópia um do outro (o lançado sem a duplicata pode ser a cópia de qualquer uma).
 */
function parcelasPorRecebimento(ls: readonly LancamentoDoRazao[], lado: LadoDaConta): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const l of ls) {
    if (tipoDe(l, lado) !== 'recebimento') continue;
    const k = chaveDoRecebimento(lado === 'clientes' ? nfDoRecebimento(l.historico) : nfDoPagamento(l.historico), l);
    let set = m.get(k);
    if (!set) { set = new Set(); m.set(k, set); }
    set.add(parcelaDoRecebimento(l.historico));
  }
  return m;
}

/** O fim do mês ('aaaa-mm' → 'aaaa-mm-31', vale para comparar datas 'aaaa-mm-dd'). */
const fimDoMes = (mes: string) => mes + '-31';

/**
 * Confere o razão do cliente (ou do fornecedor) até o fim do mês: as notas em aberto, as devoluções e as duplicidades.
 * No fornecedor, "vendido" é o comprado, "recebido" é o pago e o saldo positivo é o que a empresa deve (credor).
 */
export function conferirRazaoDoCliente(razao: RazaoDaConta, mes: string, lado: LadoDaConta = 'clientes'): RazaoConferido {
  const sinal = sinalDo(lado);
  const ate = fimDoMes(mes);
  // em ordem de data, como o resto das etapas (o Alterdata pode exportar a grade classificada por outra coluna, Valor por exemplo)
  const ls = naOrdemDasDatas(razao).lancamentos.filter(l => l.data <= ate);
  // o que está conciliado no Alterdata e soma zero está fechado: não vira nota, pagamento nem devolução (29/12/2026: "o nads não está
  // aceitando as devoluções na conta mesmo elas estando conciliadas"). Sem somar zero, nada se esconde (a regra do F7)
  const fechados = new Set(zero(ls.filter(estaConciliado).reduce((t, l) => t + l.valor, 0)) ? ls.filter(estaConciliado) : []);
  const abertos = ls.filter(l => !fechados.has(l));
  const variasNotas: { notas: string[]; data: string; valor: number }[] = [];
  const notas = new Map<string, NotaDoCliente>();
  const devolucoes: DevolucaoDoCliente[] = [];
  const duplicados: RecebimentoDuplicado[] = [];
  const semNota: RazaoConferido['semNota'] = [];
  // por recebimento: quantos em cada conta e o maior deles (os da outra conta, até esse número, são a cópia)
  const vistos = new Map<string, { primeira: string; porConta: Map<string, number>; maior: number; copias: RecebimentoDuplicado[] }>();
  const parcelasDo = parcelasPorRecebimento(abertos, lado);
  // o saldo anterior entra no saldo; o recebimento sem nota do razão paga primeiro o que ficou dele
  const anterior = centavos(-sinal * (razao.saldoInicial || 0));
  let restante = Math.max(0, anterior);
  const pagaAnterior: RazaoConferido['pagaAnterior'] = [];
  let saldo = anterior;
  const desfeitos: { nf: string; valor: number }[] = [];
  const nota = (nf: string, data: string) => {
    let n = notas.get(nf);
    if (!n) { n = { nf, data, vendido: 0, recebido: 0, aberto: 0 }; notas.set(nf, n); }
    return n;
  };
  // as notas vendidas (compradas) no razão, antes de olhar os recebimentos: o recebimento pode vir antes da nota (o adiantamento,
  // ou a mesma data). O recebimento de uma nota que não está no razão é de antes (do saldo anterior)
  for (const l of abertos) {
    const nf = tipoDe(l, lado) === 'venda' ? nfDoHistorico(l.historico) : null;
    if (nf) nota(nf, l.data);
  }
  for (const l of abertos) {
    const tipo = tipoDe(l, lado);
    // o valor visto do lado do cliente (no fornecedor, com o sinal trocado)
    const valor = sinal * l.valor;
    if (tipo === 'recebimento') {
      const nf = lado === 'clientes' ? nfDoRecebimento(l.historico) : nfDoPagamento(l.historico);
      const base = chaveDoRecebimento(nf, l);
      // duas duplicatas diferentes da nota (DUP.001 e DUP.002), de mesmo valor no mesmo dia, são dois recebimentos
      const parcelas = parcelasDo.get(base);
      const chave = parcelas && parcelas.size > 1 && !parcelas.has('') ? base + '|' + parcelaDoRecebimento(l.historico) : base;
      const conta = (l.contrapartida + ' ' + l.nomeContrapartida).trim();
      let visto = vistos.get(chave);
      if (!visto) { visto = { primeira: conta, porConta: new Map(), maior: 0, copias: [] }; vistos.set(chave, visto); }
      const naConta = (visto.porConta.get(conta) || 0) + 1;
      visto.porConta.set(conta, naConta);
      // o mesmo recebimento em outra conta no mesmo dia: duplicidade (conta uma vez). Vale o maior número de vezes numa conta só,
      // para não depender da ordem da grade: Banco, Banco e Caixa são dois recebimentos e uma cópia, venha qual vier primeiro
      if (naConta <= visto.maior) {
        let copia = visto.copias[naConta - 1];
        if (!copia) { copia = { nf: nf || '', data: l.data, valor, contas: [visto.primeira] }; visto.copias[naConta - 1] = copia; duplicados.push(copia); }
        copia.contas.push(conta);
        continue;
      }
      visto.maior = naConta;
      saldo -= valor;
      const juntas = notasDoMesmoRecebimento(l.historico);
      if (juntas.length > 1 && juntas.every(x => notas.has(x))) variasNotas.push({ notas: juntas, data: l.data, valor });
      else if (nf && notas.has(nf)) {
        const n = nota(nf, l.data);
        n.recebido = centavos(n.recebido + valor);
        (n.pagos = n.pagos || []).push({ data: l.data, valor: centavos(valor) });
      }
      // sem a nota no razão: paga o saldo anterior, se cabe nele; senão, é o pagamento solto (com a conta por onde entrou:
      // o cliente precisa dela para achar o pagamento). O recebimento de uma nota de antes do razão é para zerar o saldo
      // anterior: conciliado, não mexe (Vitor, 15/10/2026), mesmo passando do que sobrou dele
      else if (anterior > 0.005 && valor > 0 && (valor <= restante + 0.005 || !!nf)) {
        restante = centavos(Math.max(0, restante - valor));
        pagaAnterior.push({ data: l.data, valor, historico: l.historico, conta: (l.nomeContrapartida || l.contrapartida || '').trim() });
      }
      else semNota.push({ data: l.data, valor, historico: l.historico, conta: (l.nomeContrapartida || l.contrapartida || '').trim() });
      continue;
    }
    saldo -= valor;
    const nf = nfDoHistorico(l.historico);
    if (tipo === 'venda' && nf) nota(nf, l.data).vendido = centavos(nota(nf, l.data).vendido - valor);
    else if (tipo === 'devolucao') devolucoes.push({ nf: nf || '', data: l.data, valor: centavos(valor), notas: notasCitadas(l.historico) });
    else if (tipo === 'outro' && valor < 0) desfeitos.push({ nf: notaDoDesfeito(l.historico, lado), valor: -valor });
  }
  // o recebimento de várias notas, na ordem em que o histórico cita: cada uma até o que falta dela; a sobra fica na última
  for (const r of variasNotas) {
    let resto = r.valor;
    r.notas.forEach((nf, i) => {
      const n = nota(nf, r.data);
      const parte = centavos(i === r.notas.length - 1 ? resto : Math.min(resto, Math.max(0, n.vendido - n.recebido)));
      if (!parte) return;
      resto = centavos(resto - parte);
      n.recebido = centavos(n.recebido + parte);
      (n.pagos = n.pagos || []).push({ data: r.data, valor: parte });
    });
  }
  // depois de todos os recebimentos (no mesmo dia, o débito pode vir antes na grade): a nota volta a ficar em aberto
  for (const d of desfeitos) {
    const n = notas.get(d.nf);
    if (!n || n.recebido <= 0) continue;
    n.recebido = centavos(n.recebido - Math.min(d.valor, n.recebido));
    const i = n.pagos?.findIndex(p => p.valor === centavos(d.valor)) ?? -1;
    if (i >= 0) n.pagos!.splice(i, 1);
  }
  const todas = [...notas.values()].map(n => ({ ...n, aberto: centavos(n.vendido - n.recebido) }));
  // a coluna Saldo como veio, se o corte do mês é o começo da grade (mesmo fora de ordem, a soma até ali é a do fim do mês);
  // com linhas de depois do mês no meio, ela não diz o saldo daquele dia: vale o refeito na ordem das datas
  const naGrade = razao.lancamentos.slice(0, ls.length).every(l => l.data <= ate);
  const ultimo = naGrade ? razao.lancamentos[ls.length - 1] : ls[ls.length - 1];
  return {
    emAberto: todas.filter(n => n.aberto > 0 && !zero(n.aberto)),
    aMais: todas.filter(n => n.aberto < 0 && !zero(n.aberto)),
    devolucoes, duplicados, semNota, anterior, pagaAnterior, participantes: participantesDoRazao(ls),
    saldo: centavos(saldo),
    saldoDoRazao: ultimo ? centavos(-sinal * ultimo.saldo) : null,
  };
}

/**
 * O que fica guardado na marca do cliente: o arquivo, as notas em aberto (vão para a relação do cliente), o saldo
 * achado, o total das devoluções e as notas recebidas em duplicidade (só para o escritório ver).
 */
export interface RazaoDaMarca {
  arquivo: string; notas: { nf: string; data: string; aberto: number }[]; saldo: number;
  devolucoes: number; duplicadas: string[];
  /** a relação para conferir (a mini tabela embaixo do cliente): as notas em aberto e o que ficou solto */
  itens: ItemDoRazao[];
  /** sem razão importado: a relação só com os lançamentos digitados à mão (Vitor, 08/10/2026) */
  manual?: boolean;
  /** os participantes nos históricos do razão: confere se o razão é desta conta (participanteDeOutraConta) */
  participantes?: string[];
}

/**
 * Uma linha da relação: a data ('aaaa-mm-dd'), o que é, o valor (positivo = o cliente deve; negativo = abate) e o status
 * (Vitor, 07/10/2026): em aberto (a nota que o pagamento não fechou), apenas pagamento (transferência ou pagamento solto,
 * sem a nota, ou a mais) e devolução.
 */
export interface ItemDoRazao {
  data: string;
  /** a nota fiscal da linha ('' = sem nota: o pagamento solto) — Vitor, 07/10/2026: "Data, nota fiscal, descrição, valor" */
  nf: string;
  descricao: string; valor: number; status: StatusDoItem;
  /** só para o escritório (a duplicidade de recebimento e o saldo anterior credor): não vai para o cliente */
  interno?: boolean;
  /** a conta do lançamento solto (o banco ou o caixa por onde o pagamento passou) — Vitor, 07/10/2026 */
  conta?: string;
  /** digitado à mão na etapa (Vitor, 08/10/2026: "a opção de digitar manualmente caso não queira upar o razão") */
  digitado?: boolean;
  /** a nota em aberto: o valor vendido e as parcelas já recebidas (a sugestão de baixa procura as que faltam; 15/10/2026) */
  vendido?: number;
  pagos?: { data: string; valor: number }[];
}
export type StatusDoItem = 'aberto' | 'pagamento' | 'devolucao' | 'anterior';
export const ROTULO_DO_STATUS: Record<StatusDoItem, string> = { aberto: 'Em aberto', pagamento: 'Apenas pagamento', devolucao: 'Devolução', anterior: 'Conciliada (saldo anterior)' };

const dataBR = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const brl = reais;

/** O que ficou do saldo anterior depois dos recebimentos que o pagaram. */
const saldoAnteriorEmAberto = (r: RazaoConferido) => centavos(Math.max(0, r.anterior) - r.pagaAnterior.reduce((t, x) => t + x.valor, 0));

/** A relação em ordem de data: as notas em aberto, os recebimentos soltos (sem nota), as devoluções e as duplicidades. */
function itensDoRazao(r: RazaoConferido, lado: LadoDaConta): ItemDoRazao[] {
  const item = (data: string, nf: string, descricao: string, valor: number, status: StatusDoItem, interno = false, conta = ''): ItemDoRazao =>
    ({ data, nf, descricao, valor, status, ...(interno ? { interno } : {}), ...(conta ? { conta } : {}) });
  const [vendido, recebido, recebida, recebimento, venda] = lado === 'clientes' ? ['vendido', 'recebido', 'Recebida', 'Recebimento', 'Venda a prazo'] : ['comprado', 'pago', 'Paga', 'Pagamento', 'Compra a prazo'];
  return [
    ...r.emAberto.map(n => ({ ...item(n.data, n.nf, venda + (n.recebido ? ' (' + vendido + ' ' + brl(n.vendido) + ', ' + recebido + ' ' + brl(n.recebido) + ')' : ''), n.aberto, 'aberto'),
      vendido: n.vendido, ...(n.pagos?.length ? { pagos: n.pagos } : {}) })),
    ...r.aMais.map(n => item(n.data, n.nf, recebida + ' a mais', n.aberto, 'pagamento')),
    ...r.semNota.map(x => item(x.data, '', x.historico, centavos(-x.valor), 'pagamento', false, x.conta)),
    // o recebimento que zerou o saldo anterior: conciliado, nem aparece (Vitor, 15/10/2026)
    // o saldo anterior que nenhum recebimento pagou: em aberto, de antes do razão
    ...(saldoAnteriorEmAberto(r) > 0.005 ? [item('', '', 'Saldo anterior (antes do primeiro lançamento do razão)', saldoAnteriorEmAberto(r), 'aberto')] : []),
    // o saldo anterior credor abate, para a relação somar o saldo; só do escritório: não é pergunta para o cliente (28/12/2026)
    ...(r.anterior < -0.005 ? [item('', '', (lado === 'clientes' ? 'Saldo anterior credor' : 'Saldo anterior devedor (pago adiantado)') + ' (antes do primeiro lançamento do razão)', r.anterior, 'pagamento', true)] : []),
    ...r.devolucoes.map(d => item(d.data, d.nf, 'Devolução' + (d.notas.length ? ' (cita NF ' + d.notas.join(', ') + ')' : ''), centavos(-d.valor), 'devolucao')),
    ...r.duplicados.map(d => item(d.data, d.nf, recebimento + ' em duplicidade: ' + d.contas.join(' e '), centavos(d.valor), 'pagamento', true)),
  ].sort((a, b) => a.data.localeCompare(b.data));
}

/** A observação pronta para o cliente (Vitor, 07/10/2026): "No meu sistema, está em aberto: 19/08/2026 - NF 10086 - R$ 19.599,52". */
export function observacaoDoRazao(m: RazaoDaMarca): string {
  if (!m.notas.length) return '';
  const lista = m.notas.map(n => dataBR(n.data) + ' - NF ' + n.nf + ' - ' + brl(n.aberto)).join('; ');
  return 'No meu sistema, ' + (m.notas.length === 1 ? 'está' : 'estão') + ' em aberto: ' + lista;
}

export function razaoDaMarca(arquivo: string, r: RazaoConferido, lado: LadoDaConta = 'clientes'): RazaoDaMarca {
  return {
    arquivo, notas: r.emAberto.map(n => ({ nf: n.nf, data: n.data, aberto: n.aberto })), saldo: r.saldo,
    devolucoes: centavos(r.devolucoes.reduce((t, d) => t + d.valor, 0)),
    duplicadas: [...new Set(r.duplicados.map(d => d.nf).filter(Boolean))],
    itens: itensDoRazao(r, lado),
    ...(r.participantes.length ? { participantes: r.participantes } : {}),
  };
}

// ─── o que perguntar no Mandei (Vitor, 07/10/2026: no lugar da observação digitada, o "+" com o cliente todo ou as notas) ──

/** A chave de um item da relação: o que a pessoa escolhe para perguntar (guardada na marca do cliente). */
export function chaveDoItem(i: Pick<ItemDoRazao, 'data' | 'nf' | 'valor' | 'status'>): string {
  return i.data + '|' + (i.nf || '') + '|' + i.valor.toFixed(2) + '|' + i.status;
}

/** O que pode ir para o cliente: a relação sem o que é só do escritório (a duplicidade). */
export function itensPerguntaveis(razao?: RazaoDaMarca): ItemDoRazao[] {
  return (razao?.itens || []).filter(i => !i.interno);
}

/**
 * Os itens que vão para o cliente: os que a pessoa adicionou no "+" de cada linha da relação (Vitor, 07/10/2026: "colocando
 * esse + em cada linha"). Sem nada adicionado, nada vai (o Mandei é opcional); a chave que não existe mais no razão (o razão
 * mudou) sai sozinha.
 */
export function itensEscolhidos(razao: RazaoDaMarca | undefined, perguntar?: readonly string[]): ItemDoRazao[] {
  if (!perguntar?.length) return [];
  const escolha = new Set(perguntar);
  return itensPerguntaveis(razao).filter(i => escolha.has(chaveDoItem(i)));
}

/** O nome curto de um item: "NF 9971", "Pagamento 20/08/2026" ou "Devolução 03/08/2026". */
export function rotuloDoItem(i: Pick<ItemDoRazao, 'data' | 'nf' | 'status'>): string {
  if (i.nf) return 'NF ' + i.nf;
  return (i.status === 'devolucao' ? 'Devolução ' : 'Pagamento ') + (i.data ? dataBR(i.data) : '');
}

/** O "+" de uma linha: adiciona (sim) ou tira só ela. Sem nada, undefined. */
export function definirItem(razao: RazaoDaMarca | undefined, perguntar: readonly string[] | undefined, chave: string, sim: boolean): string[] | undefined {
  const todos = itensPerguntaveis(razao).map(chaveDoItem);
  if (!todos.includes(chave)) return perguntar?.length ? [...perguntar] : undefined;
  const vao = new Set(itensEscolhidos(razao, perguntar).map(chaveDoItem));
  if (sim) vao.add(chave); else vao.delete(chave);
  const lista = todos.filter(c => vao.has(c));
  return lista.length ? lista : undefined;
}

/** Uma linha para o formulário do cliente (o Mandei): data, nota fiscal, o que é, o valor, o tipo, a operação e a conta. */
export interface LinhaParaOTicket { data: string; nf: string; descricao: string; valor: string; tipo: 'nota' | 'pagamento' | 'devolucao' | 'saldo'; operacao: string; conta?: string }

/** A operação de cada linha para o cliente (Vitor, 08/10/2026: "coloque Operação (Compra, Venda)"), pelo lado da conta. */
const OPERACAO: Record<LadoDaConta, Record<LinhaParaOTicket['tipo'], string>> = {
  clientes: { nota: 'Venda', pagamento: 'Recebimento', devolucao: 'Devolução', saldo: 'Venda' },
  fornecedores: { nota: 'Compra', pagamento: 'Pagamento', devolucao: 'Devolução', saldo: 'Compra' },
};

const dataDoRazaoBR = (d: string) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');

/**
 * Os lançamentos que o cliente vê no ticket (Vitor, 07/10/2026): os do razão importado (sem a duplicidade, que é só do
 * escritório), cada um com a data, a nota (a nota em aberto) ou a conta (o pagamento solto: o banco); sem o razão, o
 * saldo do fim do mês ('aaaa-mm'). A operação (Venda, Compra…) vem do lado da conta.
 */
export function linhasParaOTicket(razao: RazaoDaMarca | undefined, saldo: number, mes: string, perguntar?: readonly string[], lado: LadoDaConta = 'clientes',
  baixas?: Readonly<Record<string, readonly { valor: number }[]>>): LinhaParaOTicket[] {
  // só o que a pessoa escolheu no "+" (sem escolha, o cliente todo)
  const doRazao = itensEscolhidos(razao, perguntar);
  if (doRazao.length) {
    return doRazao.map(i => {
      const tipo = i.status === 'aberto' ? 'nota' as const : i.status === 'devolucao' ? 'devolucao' as const : 'pagamento' as const;
      // a nota com baixa aceita vai só com o que falta
      const aceitas = i.status === 'aberto' ? baixas?.[chaveDoItem(i)] : undefined;
      const valor = aceitas?.length ? Math.max(0, Math.round(i.valor * 100) - aceitas.reduce((t, b) => t + Math.abs(b.valor), 0)) / 100 : i.valor;
      return { data: dataDoRazaoBR(i.data), nf: i.nf || '—', descricao: i.descricao, valor: reais(valor), tipo, operacao: OPERACAO[lado][tipo], ...(i.conta ? { conta: i.conta } : {}) };
    });
  }
  const [a, m] = mes.split('-').map(Number);
  const fim = String(new Date(a, m, 0).getDate()).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + a;
  return [{ data: fim, nf: '—', descricao: 'Saldo em aberto em ' + String(m).padStart(2, '0') + '/' + a, valor: reais(saldo), tipo: 'saldo', operacao: OPERACAO[lado].saldo }];
}

// ─── o lançamento digitado à mão (Vitor, 08/10/2026: "dê a opção de digitar manualmente e preencher caso não queira upar o
// razão: adicionar lançamento, com os parâmetros que estabelecemos") ───────────────────────────────────────────────

/** O que a pessoa digita: data (AAAA-MM-DD), nota fiscal, descrição, o valor (positivo) e o que é. */
export interface LancamentoDigitado { data: string; nf: string; descricao: string; valor: number; status: StatusDoItem }

/**
 * Põe o lançamento digitado na relação: no razão importado, junto dos outros; sem razão, numa relação só de digitados
 * (manual). O valor vai com o sinal da relação: em aberto soma (o cliente deve), pagamento e devolução abatem. A nota em
 * aberto entra também nas notas (a coluna "Notas em aberto" do Envio).
 */
export function comLancamentoDigitado(razao: RazaoDaMarca | undefined, l: LancamentoDigitado, saldoDaConta: number): RazaoDaMarca {
  const valor = centavos(Math.abs(l.valor) * (l.status === 'aberto' ? 1 : -1));
  const item: ItemDoRazao = { data: l.data, nf: l.nf.trim(), descricao: l.descricao.trim() || ROTULO_DO_STATUS[l.status], valor, status: l.status, digitado: true };
  const base: RazaoDaMarca = razao ?? { arquivo: 'Digitado à mão', notas: [], saldo: saldoDaConta, devolucoes: 0, duplicadas: [], itens: [], manual: true };
  const itens = [...base.itens, item].sort((a, b) => a.data.localeCompare(b.data));
  const notas = l.status === 'aberto' && item.nf ? [...base.notas, { nf: item.nf, data: item.data, aberto: valor }] : base.notas;
  return { ...base, itens, notas };
}

/** Tira um lançamento digitado (pela chave). Na relação só de digitados, tirar o último tira a relação (undefined). */
export function semLancamentoDigitado(razao: RazaoDaMarca | undefined, chave: string): RazaoDaMarca | undefined {
  if (!razao) return razao;
  const sai = razao.itens.find(i => i.digitado && chaveDoItem(i) === chave);
  if (!sai) return razao;
  const itens = razao.itens.filter(i => i !== sai);
  if (razao.manual && !itens.length) return undefined;
  // só uma: dois lançamentos iguais digitados são duas notas na relação
  const i = sai.status === 'aberto' && sai.nf ? razao.notas.findIndex(n => n.nf === sai.nf && n.data === sai.data && n.aberto === sai.valor) : -1;
  const notas = i < 0 ? razao.notas : razao.notas.filter((_, k) => k !== i);
  return { ...razao, itens, notas };
}
