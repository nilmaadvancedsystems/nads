// Preenche a planilha da DEFIS do escritório (o modelo .xlsx dele, com as abas DRE, Distribuição de Lucro e DEFIS) com a
// apuração do razão, sem mexer nas fórmulas nem no desenho. TODA célula digitada é limpa antes de preencher, inclusive os
// nomes e percentuais dos sócios: o modelo pode vir preenchido de outra empresa, e nada dela pode passar para esta. O que
// não sai do razão (PGDAS-D, sócios) fica em branco. Sem as notas do Fiscal, o quadro de entradas e saídas e as
// duplicatas saem do contábil; as duplicatas estimadas ficam em LARANJA.
import type { Cell, Worksheet } from 'exceljs';
import { calcularFormulas } from './calcular';
import type { IrpjDaDefis } from './das';
import { COLUNAS_DA_DRE, type ApuracaoDaDefis } from './apurar';
import { ABA_DO_RESUMO, GRUPOS_DO_RESUMO, LINHA_DAS_CONTAS } from './modelo';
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
/** a cor do que não é certo: apurado ou estimado, sem o pagamento lançado */
const LARANJA = 'FFE26B0A';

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
  por(dre, 'D1', 'DRE - ' + dados.empresa + ' - Janeiro a dezembro de ' + ano);
  por(defis, 'G2', 'DEFIS / ' + ano);
  por(defis, 'G6', dados.empresa);
  const resumo = wb.getWorksheet(ABA_DO_RESUMO);
  por(resumo, 'F4', dados.empresa);
  por(lucro, 'G1', 'Distribuição de lucros do Simples Nacional - ' + ano);
  por(lucro, 'D8', dados.empresa);
  if (dados.cnpj || !manterSocios) por(lucro, 'D10', dados.cnpj ? 'CNPJ: ' + dados.cnpj : null);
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
    if (apuracao.mesesSemDados.includes(ano + '-' + String(i + 1).padStart(2, '0'))) return;
    for (const c of COLUNAS_DA_DRE) if (c.doRazao || m[c.id]) por(dre, c.letra + (3 + i), m[c.id]);
  });
  // o que não é certo fica em laranja (o estilo é copiado: as células do modelo dividem o mesmo objeto)
  const emLaranja = (endereco: string, aba: Worksheet | undefined = dre) => { if (!aba) return; const c = aba.getCell(endereco); c.style = { ...c.style, font: { ...c.style.font, color: { argb: LARANJA } } }; };
  for (const p of apuracao.previstos) { const [id, i] = p.split(':'); emLaranja(COLUNAS_DA_DRE.find(c => c.id === id)!.letra + (3 + Number(i))); }
  por(dre, 'C17', apuracao.caixaInicial);
  por(dre, 'C18', apuracao.capitalRecebido);
  por(dre, 'C19', apuracao.bancoInicial);
  por(dre, 'C20', apuracao.emprestimosRecebidos);
  // o inventário do Fiscal, quando há, vale no lugar do saldo do contábil
  por(defis, 'C21', dados.estoque?.inicial ?? apuracao.estoqueInicial);
  por(defis, 'F21', dados.estoque?.final ?? apuracao.estoqueFinal);
  const { fiscal } = dados;
  // o serviço tomado costuma não estar no livro do Fiscal: aí vale o do contábil
  const quadro = fiscal ? { ...fiscal, entradas: { ...fiscal.entradas, servico: fiscal.entradas.servico || apuracao.contabil.entradas.servico } } : apuracao.contabil;
  for (const [tipo, l] of Object.entries(LINHAS_DAS_ENTRADAS)) por(dre, 'C' + l, quadro.entradas[tipo as Entrada]);
  for (const [tipo, l] of Object.entries(LINHAS_DAS_SAIDAS)) por(dre, 'C' + l, quadro.saidas[tipo as Saida]);
  // o bem parcelado sem nota (terreno, consórcio) vem do razão e soma ao que as notas ou o contábil dão
  const parcelado = (id: string, i: number) => (id === 'dupAtivoPrazo' ? apuracao.meses[i].dupAtivoPrazo : 0);
  const juntos = (a: number, b: number) => Math.round((a + b) * 100) / 100;
  const letraDe = (id: string) => COLUNAS_DA_DRE.find(c => c.id === id)!.letra;
  if (fiscal?.temColunas) {
    fiscal.duplicatas.forEach((m, i) => { for (const id of COLUNAS_DE_DUPLICATA) por(dre, letraDe(id) + (3 + i), juntos(m[id], parcelado(id, i))); });
  } else {
    apuracao.contabil.duplicatas.forEach((m, i) => {
      for (const id of COLUNAS_DE_DUPLICATA) {
        if (!m[id]) continue;
        por(dre, letraDe(id) + (3 + i), juntos(m[id], parcelado(id, i)));
        emLaranja(letraDe(id) + (3 + i));
      }
    });
  }
  // o faturamento da distribuição de lucro, pela competência (a linha 16 é dezembro do ano anterior)
  if (dados.dezembroAnterior) { por(lucro, 'F16', dados.dezembroAnterior.comercio); por(lucro, 'R16', dados.dezembroAnterior.servico); }
  const faturamento = fiscal?.faturamento ?? apuracao.contabil.faturamento;
  for (let i = 0; i < 11; i++) {
    if (!fiscal && apuracao.mesesSemDados.includes(ano + '-' + String(i + 1).padStart(2, '0'))) continue;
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
    dados.socios.forEach(([nome, parte], k) => {
      por(lucro, NOMES_DOS_SOCIOS[k], nome);
      por(lucro, ['B39', 'N39', 'B46', 'N46', 'B53', 'N53'][k], nome);
      por(lucro, PARTES_DOS_SOCIOS[k], Math.round(parte * 1e4) / 1e6);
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

  // sem aba de conferência (07/12/2026: "nao quero que esse conferir exista"); a de um arquivo antigo sai
  const velha = wb.getWorksheet('Conferir');
  if (velha) wb.removeWorksheet(velha.id);

  // 4. a fórmula guarda o último resultado (do modelo): recalcular todos, e pedir o recálculo ao abrir
  calcularFormulas(wb);
  // no resumo, a conta e o grupo sem nenhum valor no ano ficam ocultos
  if (resumo) {
    let l = LINHA_DAS_CONTAS;
    for (const [, contas] of GRUPOS_DO_RESUMO) {
      const vazias = linhas(l, l + contas.length).map(x => ({ x, vazia: 'CDEFGHIJKLMNO'.split('').every(c => !resumo.getCell(c + x).result) }));
      const semConta = vazias.slice(1).every(v => v.vazia);
      vazias.forEach((v, i) => { resumo.getRow(v.x).hidden = i ? v.vazia : semConta; });
      l += contas.length + 1;
    }
  }
  wb.calcProperties.fullCalcOnLoad = true;

  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}

/**
 * O arquivo que se entrega ao cliente (29/12/2026): a mesma planilha, com os mesmos números e fórmulas, sem o que é da
 * equipe (o laranja e o azul, que na tela dizem de onde veio o valor) e sem o que ficou vazio (as colunas da DRE sem valor no
 * ano e os sócios que não existem ficam ocultos, não apagados: a fórmula que passa por eles continua certa).
 */
export async function defisParaOCliente(bytes: Uint8Array, logo?: { jpgEmBase64: string; proporcao: number }): Promise<Uint8Array<ArrayBuffer>> {
  const modulo = await import('exceljs');
  const ExcelJS = modulo.default ?? modulo;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as ArrayBuffer);
  wb.eachSheet(aba => aba.eachRow(l => l.eachCell(c => {
    const cor = c.style.font?.color?.argb;
    if (cor === LARANJA || cor === AZUL) c.style = { ...c.style, font: { ...c.style.font, color: { argb: aba.name === 'DRE' && c.address.startsWith('P') ? 'FF6B6B73' : 'FF26262B' } } }; // o IRPJ da DRE é apagado
  })));

  // a logo entra no lugar do nome do escritório, no alto da folha (a tela não desenha imagem: lá fica o nome)
  if (logo) {
    const imagem = wb.addImage({ base64: logo.jpgEmBase64, extension: 'jpeg' });
    for (const [nome, celula, altura] of [[ABA_DO_RESUMO, 'B2', 62], [ABA_DO_LUCRO, 'B1', 62], ['DEFIS', 'B2', 84]] as const) {
      const c = wb.getWorksheet(nome)?.getCell(celula);
      if (!c) continue;
      c.value = null;
      c.worksheet.addImage(imagem, { tl: { col: Number(c.col) - 1, row: Number(c.row) - 1 }, ext: { width: Math.round(altura / logo.proporcao), height: altura }, editAs: 'oneCell' });
    }
  }

  const dre = wb.getWorksheet('DRE');
  if (dre) {
    // até a L não: embaixo dessas colunas está o quadro da margem
    for (const { letra } of COLUNAS_DA_DRE.slice(COLUNAS_DA_DRE.findIndex(c => c.letra === 'L') + 1)) {
      if (linhas(3, 14).every(l => !dre.getCell(letra + l).value)) dre.getColumn(letra).hidden = true;
    }
  }
  const lucro = wb.getWorksheet(ABA_DO_LUCRO);
  if (lucro) {
    const temSocio = PARTES_DOS_SOCIOS.map(c => !!lucro.getCell(c).value);
    const esvaziar = (l: number, de: number, ate: number) => { for (let c = de; c <= ate; c++) { const x = lucro.getRow(l).getCell(c); if (!x.isMerged || x.master === x) x.value = null; x.style = {}; } };
    temSocio.forEach((tem, k) => {
      if (tem) return;
      por(lucro, NOMES_DOS_SOCIOS[k], null);
      // o estilo é copiado: as células dividem o mesmo objeto, e a parte dos outros sócios sumiria junto
      const parte = lucro.getCell(PARTES_DOS_SOCIOS[k]);
      parte.style = { ...parte.style, numFmt: ';;;' };
      // o par de quadros sem nenhum sócio some inteiro (com o respiro de cima); com um só, o vazio do lado fica em branco
      const base = 39 + 7 * Math.floor(k / 2);
      if (!temSocio[k ^ 1]) linhas(base - 1, base + 5).forEach(l => { lucro.getRow(l).hidden = true; });
      else linhas(base, base + 5).forEach(l => esvaziar(l, k % 2 ? 14 : 2, k % 2 ? 24 : 12));
    });
    if (!temSocio.includes(true)) linhas(33, 38).forEach(l => { lucro.getRow(l).hidden = true; });
  }
  wb.calcProperties.fullCalcOnLoad = true;
  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
