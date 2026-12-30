// Preenche a planilha da DEFIS do escritório (o modelo .xlsx dele, com as abas DRE, Distribuição de Lucro e DEFIS) com a
// apuração do razão, sem mexer nas fórmulas nem no desenho. TODA célula digitada é limpa antes de preencher, inclusive os
// nomes e percentuais dos sócios: o modelo pode vir preenchido de outra empresa, e nada dela pode passar para esta. O que
// não sai do razão (PGDAS-D, sócios) fica em branco. Sem as notas do Fiscal, o quadro de entradas e saídas e as
// duplicatas saem do contábil; as duplicatas estimadas ficam em LARANJA.
import type { Cell, Worksheet } from 'exceljs';
import { calcularFormulas } from './calcular';
import type { IrpjDaDefis } from './das';
import { COLUNAS_DA_DRE, type ApuracaoDaDefis, type ColunaDaDre } from './apurar';
import { DE_DOIS_EM_DOIS } from './modelo';
import { COLUNAS_DE_DUPLICATA, LINHAS_DAS_ENTRADAS, LINHAS_DAS_SAIDAS, type ApuracaoDoFiscal, type Entrada, type Saida } from './fiscal';

const normal = (s: string) => s.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();

const temFormula = (c: Cell) => !!(c.formula || (c.value && typeof c.value === 'object' && ('formula' in c.value || 'sharedFormula' in c.value)));
/** só escreve onde não há fórmula */
function por(aba: Worksheet | undefined, endereco: string, valor: string | number | Date | null) {
  if (!aba) return;
  const c = aba.getCell(endereco);
  if (!temFormula(c)) c.value = valor;
}
const linhas = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => de + i);

export const ABA_DO_LUCRO = 'Distribuição de Lucro';
const NOMES_DOS_SOCIOS = ['B36', 'F36', 'J36', 'N36', 'R36', 'V36'];
const PARTES_DOS_SOCIOS = ['D36', 'H36', 'L36', 'P36', 'T36', 'X36'];
/** as células que se digitam: as que o preenchimento limpa (as outras são título ou fórmula), "aba!endereço" */
export const CELULAS_DIGITAVEIS: ReadonlySet<string> = new Set([
  ...[...linhas(2, 8), ...linhas(11, 14), ...linhas(17, 20)].map(l => 'DRE!C' + l),
  ...linhas(3, 14).flatMap(l => COLUNAS_DA_DRE.map(c => 'DRE!' + c.letra + l)),
  'DEFIS!C21', 'DEFIS!F21',
  ...linhas(16, 27).flatMap(l => ['F', 'H', 'R', 'T'].map(c => ABA_DO_LUCRO + '!' + c + l)),
  ...[...NOMES_DOS_SOCIOS, ...PARTES_DOS_SOCIOS].map(c => ABA_DO_LUCRO + '!' + c),
]);
/** o que a célula guarda: o nome do sócio é texto; a parte dele, percentual */
export const tipoDaCelula = (celula: string): 'texto' | 'percentual' | 'numero' =>
  !celula.startsWith(ABA_DO_LUCRO + '!') ? 'numero' : NOMES_DOS_SOCIOS.includes(celula.split('!')[1]) ? 'texto' : PARTES_DOS_SOCIOS.includes(celula.split('!')[1]) ? 'percentual' : 'numero';
/** a cor do que foi digitado à mão na tela (o azul de "valor digitado" das planilhas) */
const AZUL = 'FF1F4E9E';

/**
 * `fiscal`: a apuração das notas, quando houver; sem ela vale o que o contábil sabe. `manterSocios`: o modelo é desta
 * mesma empresa, então os nomes, os percentuais e o CNPJ dele ficam; sem dizer, vale o nome escrito na aba DEFIS.
 */
export async function preencherPlanilhaDaDefis(modelo: ArrayBuffer | Uint8Array, apuracao: ApuracaoDaDefis, dados: { empresa: string; cnpj?: string; fiscal?: ApuracaoDoFiscal; manterSocios?: boolean; dezembroAnterior?: { comercio: number; servico: number }; estoque?: { inicial: number | null; final: number | null }; irpj?: IrpjDaDefis; socios?: readonly (readonly [string, number])[]; celulas?: Readonly<Record<string, number | string>> }): Promise<Uint8Array<ArrayBuffer>> {
  const modulo = await import('exceljs');
  const ExcelJS = modulo.default ?? modulo;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(modelo as ArrayBuffer);
  const dre = wb.getWorksheet('DRE');
  const defis = wb.getWorksheet('DEFIS');
  const lucro = wb.getWorksheet(ABA_DO_LUCRO);
  // o cabeçalho tem de ser o esperado, senão os números iriam para a coluna errada
  const fora = dre ? COLUNAS_DA_DRE.filter(c => normal(String(dre.getCell(c.letra + '2').value ?? '')) !== normal(c.rotulo)) : [];
  if (!dre || !defis || fora.length) throw new Error('Esta planilha não é o modelo da DEFIS' + (fora.length ? ': a coluna ' + fora[0].letra + ' devia ser ' + fora[0].rotulo : '.'));

  const { ano } = apuracao;
  const semTipo = (s: string) => normal(s).replace(/\b(LTDA|ME|EPP|EIRELI)\b/g, '').replace(/[^A-Z0-9]/g, '');
  const manterSocios = dados.manterSocios ?? (!!semTipo(dados.empresa) && semTipo(String(defis.getCell('G6').value ?? '')) === semTipo(dados.empresa));
  // 1. limpar tudo o que é digitado
  for (const l of [...linhas(2, 8), ...linhas(11, 14), ...linhas(17, 20)]) por(dre, 'C' + l, null);
  for (const l of linhas(3, 14)) for (const c of COLUNAS_DA_DRE) por(dre, c.letra + l, null);
  por(defis, 'C21', null);
  por(defis, 'F21', null);
  for (const l of linhas(16, 27)) for (const c of ['F', 'H', 'R', 'T']) por(lucro, c + l, null);
  if (!manterSocios) {
    PARTES_DOS_SOCIOS.forEach(c => por(lucro, c, 0));
    NOMES_DOS_SOCIOS.forEach((c, i) => por(lucro, c, 'Sócio ' + (i + 1)));
    ['B39', 'N39', 'B46', 'N46', 'B53', 'N53'].forEach((c, i) => por(lucro, c, 'Sócio ' + (i + 1)));
  }

  // 2. os títulos e os meses do ano
  por(dre, 'D1', 'DRE - ' + dados.empresa + ' - JANEIRO A DEZEMBRO ' + ano);
  por(defis, 'G2', 'DEFIS / ' + ano);
  por(defis, 'G6', dados.empresa);
  por(lucro, 'G1', 'DISTRIBUIÇÃO DE LUCROS SIMPLES NACIONAL - ' + ano);
  por(lucro, 'D8', 'EMPRESA: ' + dados.empresa);
  if (dados.cnpj || !manterSocios) por(lucro, 'D10', 'CNPJ: ' + (dados.cnpj ?? ''));
  const dia = (a: number, mes: number) => new Date(Date.UTC(a, mes, 1));
  const porData = (aba: Worksheet | undefined, endereco: string, d: Date) => { if (aba?.getCell(endereco).value instanceof Date) por(aba, endereco, d); };
  linhas(0, 11).forEach(i => {
    porData(dre, 'D' + (3 + i), dia(ano, i));
    porData(dre, 'E' + (20 + i), dia(ano, i));
    for (const c of ['B', 'N']) porData(lucro, c + (16 + i), dia(ano, i - 1));
    for (const c of ['D', 'P']) porData(lucro, c + (16 + i), dia(ano, i));
  });

  // 3. preencher
  apuracao.meses.forEach((m, i) => {
    // no mês sem balancete, só o que se sabe (a guia já apurada que vence nele sumia, 30/12/2026); o resto fica em branco
    const semDados = apuracao.mesesSemDados.includes(ano + '-' + String(i + 1).padStart(2, '0'));
    for (const c of COLUNAS_DA_DRE) if ((c.doRazao && !semDados) || m[c.id]) por(dre, c.letra + (3 + i), m[c.id]);
  });
  // o que não é certo fica em laranja (o estilo é copiado: as células do modelo dividem o mesmo objeto)
  const emLaranja = (endereco: string, aba: Worksheet | undefined = dre) => { if (!aba) return; const c = aba.getCell(endereco); c.style = { ...c.style, font: { ...c.style.font, color: { argb: 'FFE26B0A' } } }; };
  for (const p of apuracao.previstos) { const [id, i] = p.split(':'); emLaranja(COLUNAS_DA_DRE.find(c => c.id === id)!.letra + (3 + Number(i))); }
  por(dre, 'C17', apuracao.caixaInicial);
  por(dre, 'C18', apuracao.capitalRecebido);
  por(dre, 'C19', apuracao.bancoInicial);
  por(dre, 'C20', apuracao.emprestimosRecebidos);
  // o inventário do Fiscal, quando há, vale no lugar do saldo do contábil
  por(defis, 'C21', dados.estoque?.inicial ?? apuracao.estoqueInicial);
  por(defis, 'F21', dados.estoque?.final ?? apuracao.estoqueFinal);
  const { fiscal } = dados;
  const { contabil } = apuracao;
  // o lado (compras ou vendas) sem nenhuma nota no Fiscal no ano fica com o do contábil (30/12/2026: saía zerado); a
  // devolução e a transferência que o Fiscal tiver valem do mesmo jeito
  const comprasDoFiscal = fiscal?.temColunas ? fiscal : null;
  const vendasDoFiscal = fiscal && (fiscal.saidas.venda || fiscal.saidas.servico) ? fiscal : null;
  // com compras no Fiscal, o tipo (uso e consumo, frete, bem) que só o contábil tem também fica: sumia das despesas. Só
  // quando o Fiscal não tem nenhuma nota dele no ano, para a mesma nota não contar duas vezes
  const noAno = (l: readonly Partial<Record<ColunaDaDre, number>>[], ids: readonly ColunaDaDre[]) => l.some(m => ids.some(id => m[id]));
  const soNoContabil = (tipo: 'usoConsumo' | 'cte' | 'ativo', ids: readonly ColunaDaDre[]) => !!comprasDoFiscal && !comprasDoFiscal.entradas[tipo] && !noAno(comprasDoFiscal.duplicatas, ids)
    && (!!contabil.entradas[tipo] || (tipo === 'cte' && noAno(apuracao.meses, ids)));
  const DO_TIPO = { usoConsumo: ['dupUsoPrazo', 'dupUsoVista'], cte: ['dupFretePrazo', 'dupFreteVista'], ativo: ['dupAtivoPrazo', 'dupAtivoVista'] } as const;
  const tiposDoContabil = (['usoConsumo', 'cte', 'ativo'] as const).filter(t => soNoContabil(t, DO_TIPO[t]));
  const colunasDoContabil = new Set<string>(tiposDoContabil.flatMap(t => DO_TIPO[t]));
  // o serviço tomado costuma não estar no livro do Fiscal, ou estar só uma parte: vale o maior
  const servicoTomado = Math.max(fiscal?.entradas.servico ?? 0, contabil.entradas.servico);
  const quadro = {
    entradas: {
      ...(comprasDoFiscal ? { ...comprasDoFiscal.entradas, ...Object.fromEntries(tiposDoContabil.map(t => [t, contabil.entradas[t]])) }
        : { ...contabil.entradas, devolucaoVenda: fiscal?.entradas.devolucaoVenda || contabil.entradas.devolucaoVenda, transferencia: fiscal?.entradas.transferencia || contabil.entradas.transferencia }),
      servico: servicoTomado,
    } as Record<Entrada, number>,
    saidas: vendasDoFiscal ? vendasDoFiscal.saidas
      : { ...contabil.saidas, devolucaoCompra: fiscal?.saidas.devolucaoCompra || contabil.saidas.devolucaoCompra, transferencia: fiscal?.saidas.transferencia || contabil.saidas.transferencia },
  };
  for (const [tipo, l] of Object.entries(LINHAS_DAS_ENTRADAS)) por(dre, 'C' + l, quadro.entradas[tipo as Entrada]);
  for (const [tipo, l] of Object.entries(LINHAS_DAS_SAIDAS)) por(dre, 'C' + l, quadro.saidas[tipo as Saida]);
  // o bem parcelado sem nota (terreno, consórcio) vem do razão e soma ao que as notas ou o contábil dão
  const parcelado = (id: string, i: number) => (id === 'dupAtivoPrazo' ? apuracao.meses[i].dupAtivoPrazo : 0);
  const juntos = (a: number, b: number) => Math.round((a + b) * 100) / 100;
  const letraDe = (id: string) => COLUNAS_DA_DRE.find(c => c.id === id)!.letra;
  for (const id of COLUNAS_DE_DUPLICATA) {
    const doFiscal = comprasDoFiscal && !colunasDoContabil.has(id) ? comprasDoFiscal.duplicatas : null;
    (doFiscal ?? contabil.duplicatas).forEach((m, i) => {
      if (!doFiscal && !m[id]) return;
      por(dre, letraDe(id) + (3 + i), juntos(m[id], parcelado(id, i)));
      if (!doFiscal) emLaranja(letraDe(id) + (3 + i));
    });
  }
  // o faturamento da distribuição de lucro, pela competência (a linha 16 é dezembro do ano anterior)
  if (dados.dezembroAnterior && (vendasDoFiscal || dados.dezembroAnterior.comercio || dados.dezembroAnterior.servico)) { por(lucro, 'F16', dados.dezembroAnterior.comercio); por(lucro, 'R16', dados.dezembroAnterior.servico); }
  const faturamento = vendasDoFiscal?.faturamento ?? apuracao.contabil.faturamento;
  for (let i = 0; i < 11; i++) {
    if (!vendasDoFiscal && apuracao.mesesSemDados.includes(ano + '-' + String(i + 1).padStart(2, '0'))) continue;
    por(lucro, 'F' + (17 + i), faturamento.comercio[i]);
    por(lucro, 'R' + (17 + i), faturamento.servico[i]);
  }

  // o IRPJ que vai no DAS: no lucro, por quadro; na DRE, a soma
  dados.irpj?.meses.forEach((m, i) => {
    if (!m) return;
    por(lucro, 'H' + (16 + i), m.comercio);
    por(lucro, 'T' + (16 + i), m.servico);
    por(dre, 'P' + (3 + i), juntos(m.comercio, m.servico));
    if (m.estimado) { emLaranja('P' + (3 + i)); emLaranja('H' + (16 + i), lucro); emLaranja('T' + (16 + i), lucro); }
  });
  // a planilha tem lugar para seis sócios; com mais que isso, ficam para preencher à mão
  if (dados.socios && dados.socios.length <= 6) {
    // três sócios de 33,33% somam 99,99%: cada parte se acerta para fechar 100%
    const somaDasPartes = dados.socios.reduce((x, [, parte]) => x + parte, 0);
    const fecha = Math.abs(somaDasPartes - 100) < 0.001 ? 100 : somaDasPartes;
    dados.socios.forEach(([nome, parte], k) => {
      por(lucro, NOMES_DOS_SOCIOS[k], nome);
      por(lucro, ['B39', 'N39', 'B46', 'N46', 'B53', 'N53'][k], nome);
      por(lucro, PARTES_DOS_SOCIOS[k], fecha === 100 ? Math.round(parte * 1e4) / 1e6 : parte / fecha);
    });
  }

  // o digitado direto na planilha da tela (09/12/2026) vale por cima de tudo, em azul
  for (const [celula, valor] of Object.entries(dados.celulas ?? {})) {
    if (!CELULAS_DIGITAVEIS.has(celula)) continue;
    const [nomeDaAba, endereco] = celula.split('!');
    const aba = wb.getWorksheet(nomeDaAba);
    por(aba, endereco, valor);
    // o nome do sócio é repetido nos quadros de baixo
    const k = NOMES_DOS_SOCIOS.indexOf(endereco);
    if (nomeDaAba === ABA_DO_LUCRO && k >= 0) por(lucro, ['B39', 'N39', 'B46', 'N46', 'B53', 'N53'][k], valor);
    const c = aba?.getCell(endereco);
    if (c) c.style = { ...c.style, font: { ...c.style.font, color: { argb: AZUL } } };
  }

  // a parte digitada arredondada (três sócios de 33,33%) se acerta para fechar 100%, só na conta da planilha e com todos preenchidos
  if (lucro && PARTES_DOS_SOCIOS.some(c => ABA_DO_LUCRO + '!' + c in (dados.celulas ?? {}))) {
    const partes = PARTES_DOS_SOCIOS.map(c => Number(lucro.getCell(c).value) || 0);
    const soma = partes.reduce((s, v) => s + v, 0);
    const falta = NOMES_DOS_SOCIOS.some((c, k) => !partes[k] && !/^(Sócio \d)?$/.test(String(lucro.getCell(c).value ?? '').trim()));
    if (!falta && Math.abs(soma - 1) < 0.000501) partes.forEach((v, k) => { if (v) por(lucro, PARTES_DOS_SOCIOS[k], v / soma); });
  }

  // "0.##%" escreve "50,%" (no Excel também): a parte inteira sai sem a vírgula
  for (const e of PARTES_DOS_SOCIOS) {
    const c = lucro?.getCell(e), v = Number(c?.value) || 0;
    if (c) c.style = { ...c.style, numFmt: Math.abs(v * 100 - Math.round(v * 100)) < 0.005 ? '0%' : '0.00%' };
  }

  // o IRPJ corrigido na distribuição de lucro muda a soma da DRE, se ela não foi digitada também
  for (let i = 0; i < 12; i++) {
    const c = dados.celulas ?? {};
    const digitou = ['H', 'T'].some(l => ABA_DO_LUCRO + '!' + l + (16 + i) in c);
    const n = (l: string) => Number(lucro?.getCell(l + (16 + i)).value) || 0;
    if (digitou && !('DRE!P' + (3 + i) in c)) por(dre, 'P' + (3 + i), juntos(n('H'), n('T')));
  }

  // sem aba de conferência (07/12/2026: "nao quero que esse conferir exista"); a de um arquivo antigo sai
  const velha = wb.getWorksheet('Conferir');
  if (velha) wb.removeWorksheet(velha.id);

  // 4. a fórmula guarda o último resultado (do modelo): recalcular todos, e pedir o recálculo ao abrir
  calcularFormulas(wb);
  wb.calcProperties.fullCalcOnLoad = true;

  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}

/** os gastos do PDF do cliente em seis assuntos: toda conta da DRE num grupo só; o IRPJ fica fora porque já está no DAS */
export const GRUPOS_DE_GASTO: readonly (readonly [string, readonly ColunaDaDre[]])[] = [
  ['Pessoal', ['salario', 'decimo13', 'ferias', 'rescisao', 'prolabore', 'autonomo']],
  ['Encargos da folha', ['gps', 'fgts', 'irrf']],
  ['Impostos', ['das', 'icmsAntecipado', 'icmsSt', 'difal', 'parcelamento']],
  ['Compras e fretes', ['dupComercioPrazo', 'dupComercioVista', 'dupUsoPrazo', 'dupUsoVista', 'dupFretePrazo', 'dupFreteVista', 'dupAtivoPrazo', 'dupAtivoVista']],
  ['Contas do mês e serviços', ['aluguel', 'energia', 'agua', 'telefone', 'internet', 'servicosTomados', 'honorarios']],
  ['Bancos e outras', ['tarifa', 'juros', 'outros']],
];

export interface NumerosDoCliente {
  ano: number;
  empresa: string;
  cnpj: string;
  receitas: number;
  despesas: number;
  /** jan a dez */
  despesasPorMes: number[];
  grupos: { nome: string; total: number }[];
  atividades: { nome: string; faturamento: number; percentual: number; irpj: number; lucro: number }[];
  lucro: number;
  lucroPorMes: number[];
  /** só os que têm parte no lucro */
  socios: { nome: string; parte: number; total: number; meses: number[] }[];
}

/** O que vai no PDF do cliente, lido da planilha pronta: os mesmos números da tela, com o que se digitou nela. */
export async function numerosDoCliente(planilha: Uint8Array, ano: number, empresa: string): Promise<NumerosDoCliente> {
  const modulo = await import('exceljs');
  const ExcelJS = modulo.default ?? modulo;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(planilha as unknown as ArrayBuffer);
  const aba = (nome: string) => { const a = wb.getWorksheet(nome); if (!a) throw new Error('Falta a aba ' + nome + ' na planilha.'); return a; };
  const dre = aba('DRE'), lucro = aba(ABA_DO_LUCRO);
  const n = (a: Worksheet, endereco: string) => {
    const x = a.getCell(endereco);
    if (!temFormula(x)) return typeof x.value === 'number' ? x.value : 0;
    // fórmula sem resultado: melhor não gerar do que mandar zero ao cliente
    if (typeof x.result !== 'number') throw new Error('A célula ' + a.name + ' ' + endereco + ' ficou sem resultado.');
    return x.result;
  };
  const atividade = (nome: string, [fat, irpj, pct, luc]: readonly string[]) => ({ nome, faturamento: n(lucro, fat + '29'), percentual: n(lucro, pct + '29'), irpj: n(lucro, irpj + '29'), lucro: n(lucro, luc + '29') });
  return {
    ano,
    // o nome do MEI traz o CPF (com traço, ponto ou nada antes do fim), e CPF não vai para o cliente
    empresa: empresa.replace(/[\s(-]*(?<!\d)\d{3}\.?\d{3}\.?\d{3}[-.\s]?\d{2}(?!\d)\)?/g, '').trim(),
    cnpj: String(lucro.getCell('D10').value ?? '').replace(/^CNPJ:\s*/, ''),
    receitas: n(dre, 'C21'),
    despesas: n(dre, 'C22'),
    despesasPorMes: linhas(3, 14).map(l => n(dre, 'AL' + l)),
    grupos: GRUPOS_DE_GASTO.map(([nome, contas]) => ({ nome, total: Math.round(contas.reduce((s, id) => s + n(dre, COLUNAS_DA_DRE.find(c => c.id === id)!.letra + '15'), 0) * 100) / 100 })),
    atividades: [atividade('Comércio e indústria', ['F', 'H', 'J', 'L']), atividade('Serviço', ['R', 'T', 'V', 'X'])],
    lucro: n(lucro, 'V34'),
    lucroPorMes: DE_DOIS_EM_DOIS.map(x => n(lucro, x + '32')),
    socios: PARTES_DOS_SOCIOS.map((parte, k) => {
      const base = 39 + 7 * Math.floor(k / 2), colunas = DE_DOIS_EM_DOIS.slice(k % 2 ? 6 : 0, k % 2 ? 12 : 6);
      return { nome: String(lucro.getCell(NOMES_DOS_SOCIOS[k]).value ?? ''), parte: n(lucro, parte), total: n(lucro, colunas[5] + base), meses: [base + 2, base + 5].flatMap(l => colunas.map(x => n(lucro, x + l))) };
    }).filter(s => s.parte),
  };
}
