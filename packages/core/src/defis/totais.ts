// Os totais do Fiscal que o robô da noite vai guardar (07/12/2026, o formato combinado com a sessão do servidor):
// defisFiscal/{codigo}_{ano} = { formato, codigo, ano, geradoEm, origem, versao, json }, um documento por empresa e ano, só
// com somas: sem nome, CPF/CNPJ nem número de nota. Daqui sai a mesma apuração das notas (apurarFiscal).
import { apurarFiscal, type ApuracaoDoFiscal, type NotaDoFiscal } from './fiscal';

export const FORMATO_DOS_TOTAIS = 'nads-defis-fiscal';
export const COLECAO_DOS_TOTAIS = 'defisFiscal';

export interface TotaisDoFiscal {
  /** mês da escrituração, CFOP, 1 = a nota tem duplicata lançada, valor. De dezembro do ano anterior a dezembro */
  entradas: [string, string, number, number][];
  saidas: [string, string, number][];
  /** a pagar, pelo mês do vencimento (só os do ano): mês, CFOP, 1 = à vista, valor */
  duplicatas: [string, string, number, number][];
  /** serviços prestados */
  servicos: [string, number][];
  /** inventários: a data e o valor */
  estoque: [string, number][];
}

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const CFOP = /^[1-7]\d{3}$/;

/** Lê o json do documento; o que não é do formato combinado é recusado inteiro (melhor sem o Fiscal que com ele errado). */
export function lerTotaisDoFiscal(json: string): TotaisDoFiscal {
  const o = JSON.parse(json) as Record<string, unknown>;
  const lista = <T>(nome: string, serve: (l: unknown[]) => boolean): T[] => {
    const l = o[nome];
    if (!Array.isArray(l) || !l.every(x => Array.isArray(x) && serve(x))) throw new Error('os totais do Fiscal vieram fora do formato (' + nome + ')');
    return l as T[];
  };
  const texto = (v: unknown, re: RegExp) => typeof v === 'string' && re.test(v);
  const valor = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const sim = (v: unknown) => v === 0 || v === 1;
  return {
    entradas: lista('entradas', l => l.length === 4 && texto(l[0], MES) && texto(l[1], CFOP) && sim(l[2]) && valor(l[3])),
    saidas: lista('saidas', l => l.length === 3 && texto(l[0], MES) && texto(l[1], CFOP) && valor(l[2])),
    duplicatas: lista('duplicatas', l => l.length === 4 && texto(l[0], MES) && texto(l[1], CFOP) && sim(l[2]) && valor(l[3])),
    servicos: lista('servicos', l => l.length === 2 && texto(l[0], MES) && valor(l[1])),
    estoque: lista('estoque', l => l.length === 2 && texto(l[0], DIA) && valor(l[1])),
  };
}

export interface FiscalDaDefis {
  fiscal: ApuracaoDoFiscal;
  /** o faturamento de dezembro do ano anterior (a primeira linha da distribuição de lucro) */
  dezembroAnterior: { comercio: number; servico: number };
  /** o inventário de 31/12 do ano anterior e o do ano; null = não há */
  estoque: { inicial: number | null; final: number | null };
}

export function fiscalDosTotais(ano: number, t: TotaisDoFiscal): FiscalDaDefis {
  const nota = (mes: string, cfop: string, valor: number, duplicatas: NotaDoFiscal['duplicatas'] = []): NotaDoFiscal => ({ data: mes + '-01', itens: [{ cfop, valor }], duplicatas });
  const notas: NotaDoFiscal[] = [
    // a compra com duplicata soma no quadro e não é à vista: as duplicatas dela vêm na outra lista, pelo vencimento
    ...t.entradas.map(([mes, cfop, tem, valor]) => nota(mes, cfop, valor, tem ? [{ vencimento: '', valor, aVista: false }] : [])),
    ...t.saidas.map(([mes, cfop, valor]) => nota(mes, cfop, valor)),
    ...t.servicos.map(([mes, valor]) => nota(mes, '5933', valor)),
    // a nota fica fora do ano (não soma no quadro): só leva a duplicata ao mês do vencimento
    ...t.duplicatas.map(([mes, cfop, aVista, valor]) => nota('0000-01', cfop, valor, [{ vencimento: mes + '-01', valor, aVista: !!aVista }])),
  ];
  const antes = apurarFiscal(ano - 1, notas).faturamento;
  const em = (dia: string) => t.estoque.find(([d]) => d === dia)?.[1] ?? null;
  return {
    fiscal: apurarFiscal(ano, notas),
    dezembroAnterior: { comercio: antes.comercio[11], servico: antes.servico[11] },
    estoque: { inicial: em(ano - 1 + '-12-31'), final: em(ano + '-12-31') },
  };
}
