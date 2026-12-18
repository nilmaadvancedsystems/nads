// O saldo ligado entre os extratos (18/12/2026): o extrato que começa no mês tem de continuar o saldo do extrato que vem antes
// dele, na mesma conta. Quando não continua, falta extrato ou linha, ou um dos dois é de outra conta. Só avisa (uma dica na
// página Extrato bancário): não trava a exportação e não lê nada a mais (usa os arquivos do Extrator que a tela já tem).
import { bancoDoArquivo } from '../../extratudo/extrator/regras/bancos';
import type { ArquivoImportado, EmpresaExtrator } from '../../extratudo/extrator/tipos';
import type { MesDoLancatudo, SaldoCertoDoMes } from '../tipos';

export interface SaldoEntreMeses {
  /** 'aaaa-mm' do último dia do extrato de antes (pode ser o próprio mês, quando o elo é dentro dele) */
  mesAnterior: string;
  /** 'aaaa-mm-dd': o último dia do extrato de antes */
  diaAnterior: string;
  /** 'aaaa-mm-dd': o primeiro dia do extrato que não continua */
  comeco: string;
  /** centavos: o saldo anterior do extrato que começa */
  inicial: number;
  /** centavos: o saldo final do extrato de antes */
  finalAnterior: number;
  /** centavos: inicial − finalAnterior */
  diferenca: number;
  arquivoDoMes: string;
  arquivoAnterior: string;
}

interface Extrato { a: ArquivoImportado; comeco: string; fim: string }

/** O arquivo de origem: os pedaços de um arquivo cortado (pedacosPorMes, cortarPorDias) levam o id dele antes do '|'. */
const origem = (a: ArquivoImportado) => a.id.split('|')[0];
const soma = (a: ArquivoImportado, f: (data: string) => boolean) => a.lancamentos.reduce((t, l) => (f(l.data) ? t + l.valor : t), 0);

/**
 * Os saldos possíveis no fim do extrato X antes do dia `c` (centavos), o principal primeiro: o saldo anterior mais o movimento
 * até a véspera de `c`; o mesmo antes de cada dia de X desde `dia` (a página repetida na virada, que a importação tira do
 * extrato seguinte sem mexer no saldo anterior dele); com as linhas do próprio dia `c`; e o saldo do dia que o banco imprime.
 */
function finaisPossiveis(x: ArquivoImportado, dia: string, c: string): number[] {
  const r: number[] = [];
  if (typeof x.saldoAnterior === 'number') {
    const base = x.saldoAnterior;
    r.push(base + soma(x, d => d < c));
    for (const d of [...new Set(x.lancamentos.map(l => l.data))].filter(d => d >= dia && d < c)) r.push(base + soma(x, y => y < d));
    if (x.lancamentos.some(l => l.data === c)) r.push(base + soma(x, d => d <= c));
  }
  for (const s of x.saldosDoDia || []) if (s.data >= dia && s.data < c && typeof s.saldo === 'number') r.push(s.saldo);
  return r;
}

/**
 * O primeiro elo do mês que não fecha, na conta `banco`: para cada extrato que começa no mês (os pedaços de um PDF cortado
 * contam como extratos), o saldo anterior dele contra o saldo final do extrato que termina logo antes. null = todos fecham,
 * ou falta dado para conferir (o mês sem extrato que começa nele, o extrato sem o saldo anterior lido, o primeiro extrato da
 * conta, o Bradesco consolidado de um lado e o simples do outro). A comparação é exata, em centavos.
 */
export function saldoEntreMeses(e: EmpresaExtrator, banco: string, primeiro: string, competencia: string): SaldoEntreMeses | null {
  const extratos: Extrato[] = [];
  for (const a of e.arquivos) {
    if (a.lado !== 'banco' || bancoDoArquivo(a, primeiro) !== banco || !a.lancamentos.length) continue;
    let comeco = a.lancamentos[0].data, fim = comeco;
    for (const l of a.lancamentos) { if (l.data < comeco) comeco = l.data; if (l.data > fim) fim = l.data; }
    extratos.push({ a, comeco, fim });
  }
  const doMes = extratos.filter(x => x.comeco.startsWith(competencia) && typeof x.a.saldoAnterior === 'number');
  for (const c of [...new Set(doMes.map(x => x.comeco))].sort()) {
    const grupo = doMes.filter(x => x.comeco === c);
    const antes = extratos.filter(x => !grupo.includes(x) && x.comeco < c);
    if (!antes.length) continue; // o primeiro extrato da conta
    const dia = antes.reduce((m, x) => { const d = x.a.lancamentos.reduce((k, l) => (l.data < c && l.data > k ? l.data : k), ''); return d > m ? d : m; }, '');
    const ultimos = antes.filter(x => x.a.lancamentos.some(l => l.data === dia));
    // o Bradesco com o Invest Fácil: o consolidado e o simples têm saldos diferentes (as aplicações), e o elo não vale
    const modelo = grupo.find(x => x.a.modeloDoBradesco)?.a.modeloDoBradesco;
    if (modelo && ultimos.some(x => x.a.modeloDoBradesco && x.a.modeloDoBradesco !== modelo)) continue;
    // o último pedaço primeiro (o dia que, sozinho, não coube num documento fica em dois pedaços: o saldo final é o do último)
    const porArquivo = ultimos.slice().sort((x, y) => (y.comeco > x.comeco ? 1 : y.comeco < x.comeco ? -1 : 0)).map(x => ({ x, finais: finaisPossiveis(x.a, dia, c) })).filter(p => p.finais.length);
    if (!porArquivo.length) continue; // sem saldo para comparar
    const finais = porArquivo.flatMap(p => p.finais).map(Math.round);
    // cada arquivo de origem do grupo fecha o elo por si (18/12/2026): a ponta do PDF de antes, cortada no mês, fecha sempre e
    // não pode calar o extrato de outra conta que começa no mesmo dia; entre pedaços do mesmo arquivo (o dia partido em dois),
    // basta um
    const porOrigem = new Map<string, Extrato[]>();
    for (const x of grupo) porOrigem.set(origem(x.a), [...(porOrigem.get(origem(x.a)) || []), x]);
    for (const doArquivo of porOrigem.values()) {
      // o BB "Consultas" (o leitor 25): a linha da virada vai no extrato da Dt. balancete e pode voltar no seguinte com o campo
      // balancete; o saldo anterior do seguinte pode não contar com ela
      const daVirada = doArquivo.reduce((t, x) => t + x.a.lancamentos.reduce((k, l) => (l.balancete && l.balancete < c ? k + l.valor : k), 0), 0);
      const iniciais = doArquivo.map(x => Math.round(x.a.saldoAnterior as number));
      if (iniciais.some(i => finais.includes(i) || (daVirada && finais.includes(Math.round(i + daVirada))))) continue;
      const inicial = iniciais[0], finalAnterior = finais[0];
      return {
        mesAnterior: dia.slice(0, 7), diaAnterior: dia, comeco: c, inicial, finalAnterior, diferenca: inicial - finalAnterior,
        arquivoDoMes: doArquivo[0].a.nome, arquivoAnterior: porArquivo[0].x.a.nome,
      };
    }
  }
  return null;
}

/** A diferença marcada como certa na conta, no mês (o "Está certo"); null = não marcada. */
export function saldoCertoDoMes(m: MesDoLancatudo, banco: string): SaldoCertoDoMes | null {
  return m.saldosCertos?.[banco] ?? null;
}

/**
 * O aviso continua aberto? Só a mesma diferença marcada como certa o cala (18/12/2026): outra diferença (o extrato trocado, uma
 * linha a mais) volta a avisar.
 */
export function saldoEntreMesesAberto(s: SaldoEntreMeses | null, m: MesDoLancatudo, banco: string): boolean {
  if (!s) return false;
  const certo = saldoCertoDoMes(m, banco);
  return !certo || certo.diferenca !== s.diferenca || certo.comeco !== s.comeco;
}

/** Marca (ou desmarca, com null) a diferença do saldo como certa na conta, no mês: uma gravação, que o Desfazer volta. */
export function marcarSaldoCerto(m: MesDoLancatudo, banco: string, s: Pick<SaldoEntreMeses, 'diferenca' | 'comeco'> | null, agora: Date, quem: string): MesDoLancatudo {
  const saldosCertos = { ...(m.saldosCertos || {}) };
  if (s) saldosCertos[banco] = { diferenca: s.diferenca, comeco: s.comeco, em: agora.toISOString(), por: quem };
  else delete saldosCertos[banco];
  const novo: MesDoLancatudo = { ...m, saldosCertos };
  if (!Object.keys(saldosCertos).length) delete novo.saldosCertos;
  return novo;
}
