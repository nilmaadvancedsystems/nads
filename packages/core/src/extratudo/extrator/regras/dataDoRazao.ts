// O extrato do BB "Consultas" traz duas datas na linha: a Dt. balancete e a Dt. movimento. Quando elas caem em meses
// diferentes (a "Devolução Juros-Lim Esp" do fim do mês), cada razão lança de um jeito: um no dia da Dt. balancete (Vitor,
// 02/12/2026: "pode considerar tudo dia 30 no leitor"), outro no da Dt. movimento (chamado YKMHGN, 23/12/2026, na 174: 31/07 no
// extrato e 03/08 no razão, e a mesma devolução saía como duas pendências, "lançado no dia errado?"). O leitor escolhe uma e guarda
// a outra; aqui vale a que o razão usou. Só na conta (nada é gravado), e só quando o razão tem o valor sobrando na outra data e
// faltando nesta: sem isso, fica a do leitor.
// 28/12/2026 (o dono, na 174: "ainda ficou errado"), mais dois casos:
// - o razão do mês da Dt. movimento ainda não foi importado e o desta data não tem o valor (balancete 30/10, movimento 03/11): espera
//   aquele mês, que é onde o extrato dele traz a linha de novo; com o razão de lá importado, se faltar, vira pendência;
// - a devolução lida sem a Dt. movimento (o extrato do computador, de leitor antigo, sem o PDF para reler: 30/09 no extrato e 01/10
//   no razão): vale o dia dos primeiros do mês seguinte em que o razão tem o mesmo valor sobrando. Só a do leitor de antes do 32: dele em
//   diante, a linha sem a outra data é do próprio mês. E sem o valor no razão ela não espera: a devolução que ninguém lançou é pendência.
import type { ArquivoImportado, EmpresaExtrator, Lancamento, LancamentoDoArquivo } from '../tipos';
import { bancoDoArquivo } from './bancos';
import { conferir } from './conferencia';

/** A outra data da linha (a que o leitor não usou), quando cai em outro mês. */
function outraData(l: Lancamento): string | null {
  const o = l.movimento || l.balancete;
  return o && o.slice(0, 7) !== l.data.slice(0, 7) ? o : null;
}

/** A devolução dos juros do limite no fim do mês: o BB a lança com a Dt. movimento no começo do mês seguinte. */
const RE_DEVOLUCAO_DOS_JUROS = /\bdevolu[cç][aã]o juros-?\s?lim\b/i;
const DIA_DO_FIM_DO_MES = 25;
const DIAS_DO_COMECO_DO_MES = 7;

/** o leitor que passou a guardar a Dt. movimento */
const LEITOR_COM_AS_DUAS_DATAS = 32;

function devolucaoSemMovimento(l: Lancamento, a: ArquivoImportado): boolean {
  return (a.leitor ?? 1) < LEITOR_COM_AS_DUAS_DATAS && !l.movimento && !l.balancete && l.valor > 0 && Number(l.data.slice(8, 10)) >= DIA_DO_FIM_DO_MES && RE_DEVOLUCAO_DOS_JUROS.test(l.historico);
}

/** Os primeiros dias do mês seguinte ao da data. */
function comecoDoMesSeguinte(data: string): string[] {
  const ano = Number(data.slice(0, 4)), mes = Number(data.slice(5, 7));
  const seguinte = mes === 12 ? ano + 1 + '-01' : ano + '-' + String(mes + 1).padStart(2, '0');
  return Array.from({ length: DIAS_DO_COMECO_DO_MES }, (_, i) => seguinte + '-' + String(i + 1).padStart(2, '0'));
}

/** A empresa com os lançamentos de duas datas do banco no dia em que o razão os lançou (a mesma, se nada muda). */
export function naDataDoRazao(e: EmpresaExtrator, banco: string, primeiro: string): EmpresaExtrator {
  const doBanco = (lado: 'banco' | 'sistema') => e.arquivos.filter(a => a.lado === lado && bancoDoArquivo(a, primeiro) === banco);
  const extratos = doBanco('banco');
  if (!extratos.some(a => a.lancamentos.some(l => outraData(l) || devolucaoSemMovimento(l, a)))) return e;
  const comId = (as: ArquivoImportado[], lado: 'banco' | 'sistema'): LancamentoDoArquivo[] =>
    as.flatMap(a => a.lancamentos.map((l, i) => ({ ...l, id: a.id + ':' + i, idArquivo: a.id, lado })));
  const extrato = comId(extratos, 'banco'), razao = comId(doBanco('sistema'), 'sistema');
  // o sentido do razão, pelo mês do lançamento (o da conciliação do Alterdata vem ao contrário)
  const sentidos = new Map<string, number>();
  const sentido = (mes: string) => {
    let s = sentidos.get(mes);
    if (s == null) {
      const doMes = (ls: LancamentoDoArquivo[]) => ls.filter(l => l.data.startsWith(mes));
      s = conferir(doMes(extrato), doMes(razao)).sistemaInvertido ? -1 : 1;
      sentidos.set(mes, s);
    }
    return s;
  };
  const contar = (ls: LancamentoDoArquivo[]) => {
    const m = new Map<string, number>();
    for (const l of ls) m.set(l.data + '|' + l.valor, (m.get(l.data + '|' + l.valor) || 0) + 1);
    return m;
  };
  const noExtrato = contar(extrato), noRazao = contar(razao);
  const quantos = (m: Map<string, number>, data: string, valor: number) => m.get(data + '|' + valor) || 0;
  const mesesDoRazao = new Set(razao.map(l => l.data.slice(0, 7)));
  let mudou = false;
  const novos = new Map<string, Lancamento[]>();
  for (const a of extratos) {
    const lancamentos = a.lancamentos.map(l => {
      const noRazaoDe = (d: string) => quantos(noRazao, d, l.valor) || quantos(noRazao, d, -l.valor);
      const sobraEm = (d: string) => !!noRazaoDe(d) && quantos(noRazao, d, l.valor * sentido(d.slice(0, 7))) > quantos(noExtrato, d, l.valor);
      const candidatas = devolucaoSemMovimento(l, a) ? comecoDoMesSeguinte(l.data) : [];
      const lida = outraData(l);
      const outra = lida ?? candidatas.find(sobraEm);
      if (!outra) return l;
      // o razão do mês seguinte ainda não veio (e o deste mês, sim): a linha espera por ele
      const esperaOMes = !!lida && outra > l.data && mesesDoRazao.has(l.data.slice(0, 7)) && !mesesDoRazao.has(outra.slice(0, 7));
      const sobraNaOutra = esperaOMes || sobraEm(outra);
      if (!sobraNaOutra) return l;
      const faltaNesta = quantos(noRazao, l.data, l.valor * sentido(l.data.slice(0, 7))) < quantos(noExtrato, l.data, l.valor);
      if (!faltaNesta) return l;
      noExtrato.set(l.data + '|' + l.valor, quantos(noExtrato, l.data, l.valor) - 1);
      noExtrato.set(outra + '|' + l.valor, quantos(noExtrato, outra, l.valor) + 1);
      mudou = true;
      const novo: Lancamento = { ...l, data: outra };
      delete novo.movimento;
      delete novo.balancete;
      return { ...novo, ...(l.movimento ? { balancete: l.data } : { movimento: l.data }) };
    });
    novos.set(a.id, lancamentos);
  }
  return mudou ? { ...e, arquivos: e.arquivos.map(a => (novos.has(a.id) ? { ...a, lancamentos: novos.get(a.id) as Lancamento[] } : a)) } : e;
}
