// A saída do Lançatudo: o arquivo de importação do Alterdata no padrão do escritório (o mesmo do Creditor e dos Cartões:
// creditor/arquivos/gerar.ts) e a Simples Conferência, uma planilha para conferir antes de importar.
// Entrou no banco: D banco / C contrapartida. Saiu: D contrapartida / C banco.
import * as XLSX from 'xlsx';
import type { ContaDoPlano } from '../../empresas/cadastro/tipos';
import type { LinhaDeImportacao } from '../../extratudo/creditor/arquivos/gerar';
import type { LinhaDoRegistro, NotaAssociada, SituacaoDaLinha } from '../tipos';
import { sinalDaPartida, valorDoPrincipal } from './partidas';

const dataBR = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);

/** As linhas que vão para o Alterdata: as conciliadas e, se pedido, as sugeridas pelo razão. */
export function linhasParaExportar(linhas: readonly LinhaDoRegistro[], comSugeridas = false): LinhaDoRegistro[] {
  return linhas.filter(l => !!l.conta && !l.problema && (l.situacao === 'conciliada' || (comSugeridas && l.situacao === 'sugerida')));
}

/** O lançamento de uma linha no layout de importação. */
export function lancamentoDaLinha(l: LinhaDoRegistro): LinhaDeImportacao {
  const entrada = l.valor > 0;
  return {
    automatico: '', data: dataBR(l.data),
    debito: entrada ? l.contaDoBanco : (l.conta as string), credito: entrada ? (l.conta as string) : l.contaDoBanco,
    codHistorico: l.codHistorico || '', historico: l.historico, valor: Math.abs(l.valor) / 100, documento: l.documento || '',
  };
}

/**
 * Os lançamentos de uma linha: um só, ou, com partidas, o principal na conta da linha e um por partida. O que soma ao valor
 * do banco sai/entra pelo banco do mesmo lado do principal; o que abate vai do lado contrário — assim a conta do banco
 * fecha com o extrato.
 */
export function lancamentosDaLinha(l: LinhaDoRegistro): LinhaDeImportacao[] {
  if (!l.partidas?.length) return [lancamentoDaLinha(l)];
  const entrada = l.valor > 0;
  const principal = lancamentoDaLinha({ ...l, valor: (entrada ? 1 : -1) * valorDoPrincipal(l.valor, l.partidas) });
  return [principal, ...l.partidas.map(x => {
    const mesmoLado = sinalDaPartida(x.tipo, entrada) > 0;
    const doBancoEntra = entrada === mesmoLado; // o banco é debitado (entra dinheiro) ou creditado (sai)
    return {
      // cortado em 250 (17/12/2026): "Juros " + um histórico de 250 passava de 255 e o .xls (BIFF8) cortava calado
      ...principal, historico: (ROTULO_DA_PARTIDA[x.tipo] + ' ' + l.historico).trim().slice(0, 250), valor: x.valor / 100,
      debito: doBancoEntra ? l.contaDoBanco : x.conta, credito: doBancoEntra ? x.conta : l.contaDoBanco,
    };
  })];
}

const ROTULO_DA_PARTIDA = { juros: 'Juros', multa: 'Multa', desconto: 'Desconto', tarifa: 'Tarifa' } as const;

export function lancamentosParaImportar(linhas: readonly LinhaDoRegistro[], comSugeridas = false): LinhaDeImportacao[] {
  return linhasParaExportar(linhas, comSugeridas).flatMap(lancamentosDaLinha);
}

/** Os rótulos da situação na Simples Conferência: os mesmos da tela (ROTULO_SITUACAO do Registro), copiados (17/12/2026). */
export const ROTULO_DA_SITUACAO_NA_CONFERENCIA: Record<SituacaoDaLinha, string> = {
  conciliada: 'Conciliada', sugerida: 'Sugerida', pendente: 'Sem conta', ignorada: 'Fora', 'no-razao': 'No razão',
};

/**
 * As linhas da Simples Conferência: todas as do mês (17/12/2026, decisão do dono: ela sai antes de o mês estar todo
 * conciliado, para revisar com as pendentes; as Fora e No razão também, marcadas, para mostrar o mês inteiro).
 */
export function linhasDaConferencia(linhas: readonly LinhaDoRegistro[]): LinhaDoRegistro[] {
  return [...linhas];
}

/** Quantos lançamentos do extrato entraram na Simples Conferência (o número que vai no registro da saída). */
export function quantidadeNaConferencia(linhas: readonly LinhaDoRegistro[]): number {
  return linhasDaConferencia(linhas).length;
}

/**
 * Os lançamentos de uma linha na conferência. Sem conta (ou com a conta com problema, que também fica 'pendente'):
 * um só, com o valor inteiro e a contrapartida em branco — as partidas ficam de fora, porque sem a conta do principal
 * não dá para dividir (17/12/2026).
 */
function lancamentosNaConferencia(l: LinhaDoRegistro): LinhaDeImportacao[] {
  if (l.situacao === 'pendente' || !l.conta) return [lancamentoDaLinha({ ...l, conta: '', partidas: undefined })];
  return lancamentosDaLinha(l);
}

/**
 * A Simples Conferência: uma planilha (.xlsx) com cada lançamento em duas linhas, a do débito e a do crédito — Data,
 * Histórico, Débito, Crédito, Conta, Classificação, Nome da conta e Situação —, para conferir antes de importar.
 * Traz o mês inteiro (17/12/2026): a Situação diz o que vai para o Alterdata (Conciliada; Sugerida se aceitar) e o que
 * não vai (Sem conta, com a contrapartida em branco; Fora; No razão, que já está lá).
 * comSugeridas não muda mais nada (as sugeridas sempre entram, marcadas); fica só para quem ainda passa.
 */
export function planilhaDaConferencia(linhas: readonly LinhaDoRegistro[], plano: readonly ContaDoPlano[] | null, _comSugeridas?: boolean): Uint8Array {
  const porCodigo = new Map((plano || []).map(c => [c.codigo, c]));
  const aoa: (string | number)[][] = [['Data', 'Histórico', 'Débito', 'Crédito', 'Conta', 'Classificação', 'Nome da conta', 'Situação']];
  for (const l of linhasDaConferencia(linhas)) {
    const situacao = ROTULO_DA_SITUACAO_NA_CONFERENCIA[l.situacao] + (l.problema ? ' — ' + l.problema : '');
    for (const x of lancamentosNaConferencia(l)) {
      for (const [conta, lado] of [[x.debito, 'D'], [x.credito, 'C']] as const) {
        const c = conta ? porCodigo.get(conta) : undefined;
        // Fora do plano, o nome da linha só vale para a conta do principal; a de juros/multa/etc. fica sem nome (17/12/2026).
        const nome = c?.nome || (conta && conta === l.conta ? l.nomeDaConta : '');
        aoa.push([x.data, x.historico, lado === 'D' ? x.valor : '', lado === 'C' ? x.valor : '', /^\d+$/.test(conta) ? Number(conta) : conta, c?.classificacao || '', nome, situacao]);
      }
    }
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 1; r < aoa.length; r++) for (const col of [2, 3]) {
    const cel = ws[XLSX.utils.encode_cell({ r, c: col })];
    if (cel && typeof cel.v === 'number') cel.z = '#,##0.00';
  }
  ws['!cols'] = [{ wch: 11 }, { wch: 60 }, { wch: 14 }, { wch: 14 }, { wch: 9 }, { wch: 16 }, { wch: 40 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Conferencia');
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer);
}

/**
 * As baixas das notas (17/12/2026, como o Mister: "Exportar baixa NF-e entrada/saída, NFS-e tomado/prestado"): cada parcela paga
 * no mês, pela nota associada à linha do extrato — o dia do pagamento, a nota, o lado, a empresa, o valor da parcela e o que o banco
 * pagou, com os juros, a multa, o desconto e a tarifa das partidas e as retenções da NFS-e. Uma aba por tipo de baixa.
 */
export function planilhaDasBaixas(linhas: readonly LinhaDoRegistro[], notas: Readonly<Record<string, NotaAssociada>>): Uint8Array {
  const reais = (c: number) => Math.round(c) / 100;
  const ABAS: { nome: string; tipos: string[] }[] = [
    { nome: 'NF-e entrada', tipos: ['Compra'] }, { nome: 'NF-e saida', tipos: ['Venda'] },
    { nome: 'NFS-e tomado', tipos: ['Serviço tomado'] }, { nome: 'NFS-e prestado', tipos: ['Serviço prestado'] },
  ];
  const wb = XLSX.utils.book_new();
  const cabeca = ['Pagamento', 'Nota', 'Modelo', 'Parcela', 'Vencimento', 'CNPJ/CPF', 'Empresa', 'Valor da parcela', 'Pago no banco', 'Juros', 'Multa', 'Desconto', 'Tarifa', 'Retenções', 'Histórico do banco'];
  for (const aba of ABAS) {
    const aoa: (string | number)[][] = [cabeca];
    for (const l of linhas) {
      const n = notas[l.chave];
      if (!n || !aba.tipos.includes(n.tipo)) continue;
      const da = (t: string) => reais((l.partidas || []).filter(p => p.tipo === t).reduce((x, p) => x + p.valor, 0)) || '';
      aoa.push([
        l.data.split('-').reverse().join('/'), n.numero, n.modelo, n.parcela + '/' + n.parcelas, n.vencimento.split('-').reverse().join('/'), n.cnpj, n.empresa,
        reais(n.valor), reais(Math.abs(l.valor)), da('juros'), da('multa'), da('desconto'), da('tarifa'),
        (n.retencoes || []).map(r => r.imposto + ' ' + reais(r.valor).toFixed(2).replace('.', ',')).join(' · '), l.historicoDoBanco,
      ]);
    }
    if (aoa.length === 1) continue;
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    for (let r = 1; r < aoa.length; r++) for (const col of [7, 8, 9, 10, 11, 12]) {
      const cel = ws[XLSX.utils.encode_cell({ r, c: col })];
      if (cel && typeof cel.v === 'number') cel.z = '#,##0.00';
    }
    ws['!cols'] = [{ wch: 11 }, { wch: 10 }, { wch: 9 }, { wch: 8 }, { wch: 11 }, { wch: 16 }, { wch: 40 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 28 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, ws, aba.nome);
  }
  if (!wb.SheetNames.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cabeca]), 'Sem baixas');
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer);
}

/** Quantas baixas há no mês (as linhas com nota associada). */
export const quantasBaixas = (linhas: readonly LinhaDoRegistro[], notas: Readonly<Record<string, NotaAssociada>>) => linhas.filter(l => !!notas[l.chave]).length;

export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** O nome do arquivo: lancatudo_<código>_<banco>_<aaaa-mm>.xls (ou _conferencia.xlsx). */
export function nomeDoArquivoDoLancatudo(codigo: number | null, banco: string, competencia: string, conferencia = false): string {
  const b = banco.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '');
  return 'lancatudo_' + (codigo ?? 'empresa') + '_' + (b || 'banco') + '_' + competencia + (conferencia ? '_conferencia.xlsx' : '.xls');
}
