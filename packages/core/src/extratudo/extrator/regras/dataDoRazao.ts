// O extrato do BB "Consultas" traz duas datas na linha: a Dt. balancete e a Dt. movimento. Quando elas caem em meses
// diferentes (a "Devolução Juros-Lim Esp" do fim do mês), cada razão lança de um jeito: um no dia da Dt. balancete (Vitor,
// 02/12/2026: "pode considerar tudo dia 30 no leitor"), outro no da Dt. movimento (chamado YKMHGN, 23/12/2026, na 174: 31/07 no
// extrato e 03/08 no razão, e a mesma devolução saía como duas pendências, "lançado no dia errado?"). O leitor escolhe uma e guarda
// a outra; aqui vale a que o razão usou. Só na conta (nada é gravado), e só quando o razão tem o valor sobrando na outra data e
// faltando nesta: sem isso, fica a do leitor.
import type { ArquivoImportado, EmpresaExtrator, Lancamento, LancamentoDoArquivo } from '../tipos';
import { bancoDoArquivo } from './bancos';
import { conferir } from './conferencia';

/** A outra data da linha (a que o leitor não usou), quando cai em outro mês. */
function outraData(l: Lancamento): string | null {
  const o = l.movimento || l.balancete;
  return o && o.slice(0, 7) !== l.data.slice(0, 7) ? o : null;
}

/** A empresa com os lançamentos de duas datas do banco no dia em que o razão os lançou (a mesma, se nada muda). */
export function naDataDoRazao(e: EmpresaExtrator, banco: string, primeiro: string): EmpresaExtrator {
  const doBanco = (lado: 'banco' | 'sistema') => e.arquivos.filter(a => a.lado === lado && bancoDoArquivo(a, primeiro) === banco);
  const extratos = doBanco('banco');
  if (!extratos.some(a => a.lancamentos.some(outraData))) return e;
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
  let mudou = false;
  const novos = new Map<string, Lancamento[]>();
  for (const a of extratos) {
    const lancamentos = a.lancamentos.map(l => {
      const outra = outraData(l);
      if (!outra || !(quantos(noRazao, outra, l.valor) || quantos(noRazao, outra, -l.valor))) return l;
      const sobraNaOutra = quantos(noRazao, outra, l.valor * sentido(outra.slice(0, 7))) > quantos(noExtrato, outra, l.valor);
      const faltaNesta = quantos(noRazao, l.data, l.valor * sentido(l.data.slice(0, 7))) < quantos(noExtrato, l.data, l.valor);
      if (!sobraNaOutra || !faltaNesta) return l;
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
