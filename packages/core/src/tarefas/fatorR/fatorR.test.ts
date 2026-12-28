// A Projeção do Fator R (26/11/2026). Todos os números são inventados; as contas são as das fórmulas da planilha
// "PROJEÇÃO FATOR R 6.0" (aba FOLHA: N5 = SOMA da folha de 12 linhas, R5 = SOMA do faturamento; aba PROJEÇÃO: J15 = N5/R5,
// J29 = folha do mês / receita do mês, J31 = FS12/RBT12 da janela da projeção).
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { extratoDoPgdas } from '../pgdas/extrato';
import {
  anoPadraoDaProjecao, anosDaProjecao, defasagemDaFolha, folhaQueEntraNoPa, comOExtrato, competenciasDaProjecao, competenciasEntre, comValorDoMes, fatorRDoPa, fatorRVazio,
  htmlDoFatorR, receitaPorAnexo, idDoFatorR, lerFatorRDoAno, linhasDoFatorR, mesesDaEmpresa, planilhaDoFatorR, relatorioDoFatorR, somarMeses,
  type FatorRDoAno, type MesDoFatorR,
} from './index';

const dig = (valor: number) => ({ valor, fonte: 'digitado' as const });

// a aba FOLHA de uma empresa fictícia: de 11/2025 a 10/2026 os meses fechados; depois, a projeção de 2027
const FECHADOS = competenciasEntre('2025-11', '2026-10');
function planilhaFicticia(): Record<string, MesDoFatorR> {
  const meses: Record<string, MesDoFatorR> = {};
  FECHADOS.forEach((c, i) => { meses[c] = { receita: dig(40000 + 1000 * i), folha: dig(11000 + 100 * i) }; });
  // 11/2026 e 12/2026 em branco, como na planilha; a projeção de 2027 com a receita e a folha digitadas
  competenciasEntre('2027-01', '2027-12').forEach((c, i) => { meses[c] = { receita: dig(50000), folha: dig(14000 + 500 * i) }; });
  return meses;
}
/** a fórmula da planilha: SOMA de 12 linhas da aba FOLHA a partir de uma competência */
const somaDaPlanilha = (meses: Record<string, MesDoFatorR>, de: string, k: 'receita' | 'folha') =>
  competenciasEntre(de, somarMeses(de, 11)).reduce((s, c) => s + (meses[c]?.[k]?.valor ?? 0), 0);

describe('defasagem da folha (o dono, 27/11/2026: "folha 2027 cai 3 meses depois do fato gerador, 2026 2 meses", contando o mês do fato gerador)', () => {
  it('pelo ano do PA: a folha vai até 1 mês antes do PA até 2026, 2 meses antes de 2027 em diante', () => {
    expect(['2025-06', '2026-01', '2026-12', '2027-01', '2030-05'].map(defasagemDaFolha)).toEqual([1, 1, 1, 2, 2]);
  });

  it('a folha que entra em cada PA: a do mês anterior até 2026, a de 2 meses antes de 2027 em diante; nenhuma no PA 01/2027', () => {
    expect(['2025-06', '2026-05', '2026-12', '2027-01', '2027-02', '2027-03'].map(folhaQueEntraNoPa)).toEqual(['2025-05', '2026-04', '2026-11', null, '2026-12', '2027-01']);
  });

  it('a janela da folha: 12 meses pela competência, o último N meses antes do PA', () => {
    const janela = (pa: string) => { const r = fatorRDoPa({}, pa); return [r.folhaDe, r.folhaAte, r.de, r.ate]; };
    expect(janela('2025-06')).toEqual(['2024-06', '2025-05', '2024-06', '2025-05']);
    // a correção do dono: no PA 08/2026, a folha de 08/2025 a 07/2026
    expect(janela('2026-08')).toEqual(['2025-08', '2026-07', '2025-08', '2026-07']);
    expect(janela('2027-06')).toEqual(['2026-05', '2027-04', '2026-06', '2027-05']);
    // a Projeção 1 (jan/27) da planilha soma a folha de 12/2025 a 11/2026
    expect(janela('2027-01').slice(0, 2)).toEqual(['2025-12', '2026-11']);
    // na virada, a janela da folha fica parada um mês
    expect(janela('2026-12').slice(0, 2)).toEqual(['2025-12', '2026-11']);
  });
});

describe('fatorRDoPa', () => {
  const meses = planilhaFicticia();

  it('o "banco de dados" da planilha: a receita e a folha de 11/2025 a 10/2026, o PA 11/2026', () => {
    const r = fatorRDoPa(meses, '2026-11');
    expect([r.de, r.ate, r.folhaDe, r.folhaAte, r.defasagem]).toEqual(['2025-11', '2026-10', '2025-11', '2026-10', 1]);
    // 12 × 40.000 + 1.000 × (0 + … + 11)
    expect(r.rbt12).toBe(546000);
    // 12 × 11.000 + 100 × (0 + … + 11)
    expect(r.fs12).toBe(138600);
    expect(r.rbt12).toBe(somaDaPlanilha(meses, '2025-11', 'receita'));
    expect(r.fs12).toBe(somaDaPlanilha(meses, '2025-11', 'folha'));
    // 138.600 / 546.000 = 25,3846…% → 25,38% (o J15 da planilha)
    expect(r.fator).toBe(25.38);
    expect(r.anexo).toBe('V');
    // 28% de 546.000 = 152.880; faltam 14.280
    expect(r.folhaQueFalta).toBe(14280);
    expect([r.mesesComReceita, r.mesesComFolha]).toEqual([12, 12]);
  });

  it('as 12 projeções: a receita e a folha são SOMAs de 12 linhas, a da folha com a defasagem', () => {
    for (let k = 0; k < 12; k++) {
      const pa = somarMeses('2026-12', k);
      const r = fatorRDoPa(meses, pa);
      const de = somarMeses(pa, -12), folhaDe = somarMeses(pa, -11 - defasagemDaFolha(pa));
      expect([r.de, r.folhaDe]).toEqual([de, folhaDe]);
      expect(r.rbt12).toBeCloseTo(somaDaPlanilha(meses, de, 'receita'), 2);
      expect(r.fs12).toBeCloseTo(somaDaPlanilha(meses, folhaDe, 'folha'), 2);
      const ratio = somaDaPlanilha(meses, folhaDe, 'folha') / somaDaPlanilha(meses, de, 'receita');
      expect(r.fator).toBe(Math.trunc(Number((ratio * 10000).toPrecision(15))) / 100);
    }
  });

  it('sem receita na janela, sem Fator R (o SEERRO da planilha)', () => {
    const r = fatorRDoPa({}, '2026-01');
    expect(r).toMatchObject({ rbt12: 0, fs12: 0, fator: null, anexo: null, folhaQueFalta: null, mesesComReceita: 0 });
  });

  it('27,996% fica no Anexo V; com a folha que falta, chega aos 28% e vai para o III', () => {
    // PA de 2025: a folha e a receita do mês antes do PA
    const meses: Record<string, MesDoFatorR> = { '2025-01': { receita: dig(100000), folha: dig(27996) } };
    const r = fatorRDoPa(meses, '2025-02');
    expect([r.fator, r.anexo, r.folhaQueFalta]).toEqual([27.99, 'V', 4]);
    meses['2025-01'] = { receita: dig(100000), folha: dig(27996 + 4) };
    expect(fatorRDoPa(meses, '2025-02')).toMatchObject({ fator: 28, anexo: 'III', folhaQueFalta: 0 });
    // receita quebrada: a folha que falta arredonda para cima, e chega
    meses['2025-01'] = { receita: dig(33333.33), folha: dig(0) };
    const q = fatorRDoPa(meses, '2025-02');
    meses['2025-01'] = { receita: dig(33333.33), folha: dig(q.folhaQueFalta as number) };
    expect(fatorRDoPa(meses, '2025-02').anexo).toBe('III');
  });
});

describe('linhasDoFatorR', () => {
  it('a linha do mês: a receita, a folha, o fator do mês (folha ÷ receita, a linha "Fator R:" da planilha) e o do PA', () => {
    const ls = linhasDoFatorR(planilhaFicticia(), '2027-01', '2027-12');
    expect(ls).toHaveLength(12);
    // a folha na linha do PA em que ela entra (o dono, 27/11/2026: "um mês para baixo em 2026 e 2 em 2027"): o PA 01/2027 não
    // ganha folha nova; o 02/2027 ganha a de 12/2026 (em branco); o 03/2027, a de 01/2027
    expect(ls[0]).toMatchObject({ competencia: '2027-01', receita: dig(50000), folha: null, folhaCompetencia: null, fatorDoMes: null, pa: '2027-01', de: '2026-01', ate: '2026-12', folhaDe: '2025-12', folhaAte: '2026-11' });
    expect(ls[1]).toMatchObject({ folha: null, folhaCompetencia: '2026-12' });
    expect(ls[2]).toMatchObject({ folha: dig(14000), folhaCompetencia: '2027-01', fatorDoMes: 28 });
    // em 2026, a do mês anterior: no PA 11/2026, a folha de 10/2026 (12.100)
    expect(linhasDoFatorR(planilhaFicticia(), '2026-11', '2026-11')[0]).toMatchObject({ folha: dig(12100), folhaCompetencia: '2026-10' });
    // 11/2026 e 12/2026 em branco: a janela de 01/2027 tem 10 meses com número
    expect(ls[0].mesesComReceita).toBe(10);
    // o mês sem receita não tem fator do mês
    expect(linhasDoFatorR(planilhaFicticia(), '2026-12', '2026-12')[0].fatorDoMes).toBeNull();
  });
});

describe('o documento por empresa e ano', () => {
  it('o ano que a tela abre e os anos que ela lê', () => {
    expect(anoPadraoDaProjecao(new Date(2026, 10, 26))).toBe(2027);
    expect(anoPadraoDaProjecao(new Date(2026, 3, 1))).toBe(2026);
    expect(anosDaProjecao(2027)).toEqual([2025, 2026, 2027]);
    expect(anosDaProjecao(2026)).toEqual([2024, 2025, 2026]);
    expect(competenciasDaProjecao(2027)).toHaveLength(24);
    expect(competenciasDaProjecao(2027)[0]).toBe('2026-01');
    expect(idDoFatorR(2027, 481)).toBe('2027_481');
  });

  it('troca e tira o valor do mês; recusa o negativo e o mês de outro ano', () => {
    let d = fatorRVazio(2027, 9001);
    d = comValorDoMes(d, '2027-03', 'receita', 1234.567);
    expect(d.receita).toEqual({ '03': 1234.57 });
    d = comValorDoMes(d, '2027-03', 'folha', 500, 'pdf');
    expect(d.doPdf).toEqual(['f03']);
    // digitar por cima tira a marca do PDF
    d = comValorDoMes(d, '2027-03', 'folha', 600);
    expect([d.folha, d.doPdf]).toEqual([{ '03': 600 }, []]);
    expect(comValorDoMes(d, '2027-03', 'receita', -1)).toBe(d);
    expect(comValorDoMes(d, '2026-03', 'receita', 1)).toBe(d);
    d = comValorDoMes(d, '2027-03', 'receita', null);
    expect(d.receita).toEqual({});
  });

  it('lê o documento do banco e deixa de fora o que não fecha', () => {
    const d = lerFatorRDoAno({ ano: 2027, codigo: 9001, receita: { '01': 10, '13': 5, '02': -1, '03': 'x' }, folha: { '01': 2 }, doPdf: ['r01', 'zz', 'r01'], atualizadoPor: 'Fulana' });
    expect(d).toEqual({ ano: 2027, codigo: 9001, receita: { '01': 10 }, folha: { '01': 2 }, doPdf: ['r01'], atualizadoEm: '', atualizadoPor: 'Fulana' });
    expect(lerFatorRDoAno({ ano: 2027, codigo: 0 })).toBeNull();
    expect(lerFatorRDoAno(null)).toBeNull();
  });

  it('digitado por cima do PGDAS-D vale mais; apagar volta ao do robô (03/12/2026: os campos que não se editavam)', () => {
    let doc = fatorRVazio(2026, 7);
    doc = comValorDoMes(doc, '2026-09', 'folha', 999, 'acima-do-pgdas');
    expect(doc.acimaDoPgdas).toEqual(['f09']);
    const pg = { meses: { '2026-09': { receita: 1000 } }, folhas: { '2026-09': { valor: 350 } } };
    expect(mesesDaEmpresa([doc], pg)['2026-09']).toEqual({ receita: { valor: 1000, fonte: 'pgdas' }, folha: { valor: 999, fonte: 'digitado', doPgdas: 350 } });
    expect(lerFatorRDoAno({ ...doc })?.acimaDoPgdas).toEqual(['f09']);
    doc = comValorDoMes(doc, '2026-09', 'folha', null);
    expect(doc.acimaDoPgdas).toBeUndefined();
    expect(mesesDaEmpresa([doc], pg)['2026-09'].folha).toEqual({ valor: 350, fonte: 'pgdas' });
  });
  it('o PGDAS-D do robô vale mais que o digitado (a receita e a folha do 2.3)', () => {
    const docs: FatorRDoAno[] = [
      { ...fatorRVazio(2026, 9001), receita: { '09': 1000, '10': 2000 }, folha: { '09': 300, '10': 400 }, doPdf: ['r10'] },
    ];
    const m = mesesDaEmpresa(docs, { meses: { '2026-10': { receita: 2500 } }, folhas: { '2026-09': { valor: 350 } } });
    expect(m['2026-09']).toEqual({ receita: { valor: 1000, fonte: 'digitado' }, folha: { valor: 350, fonte: 'pgdas' } });
    expect(m['2026-10']).toEqual({ receita: { valor: 2500, fonte: 'pgdas' }, folha: { valor: 400, fonte: 'digitado' } });
    expect(mesesDaEmpresa(docs, null)['2026-10'].receita).toEqual({ valor: 2000, fonte: 'pdf' });
  });
});

describe('o PDF do extrato do PGDAS-D subido na tela', () => {
  const TEXTO = [
    'Extrato do Simples Nacional Período de Apuração (PA): 10/2026 Número da Declaração: 99888777202610001',
    'CNPJ Matriz: 99.888.777/0001-66 Nome empresarial: CLINICA FICTICIA LTDA Data de abertura no CNPJ: 02/03/2015',
    'Receita Bruta do PA (RPA) - Competência 30.000,00 0,00 30.000,00',
    '2.2) Receitas Brutas Anteriores (R$) 2.2.1) Mercado Interno 11/2025 10.000,00 12/2025 20.000,00',
    '2.2.2) Mercado Externo 11/2025 0,00 12/2025 0,00',
    '2.3) Folha de Salários Anteriores (R$) 11/2025 3.000,00 12/2025 4.000,00',
    '3) Resumo da Declaração',
  ].join(' ');
  const empresa = { codigo: 9001, cnpj: '99888777000166' };

  it('enche a receita e a folha dos anos da tela, marcados como do PDF', () => {
    const atuais = new Map([[2026, { ...fatorRVazio(2026, 9001), folha: { '01': 1 } }]]);
    const r = comOExtrato(atuais, extratoDoPgdas(TEXTO), empresa, [2025, 2026, 2027]);
    if ('erro' in r) throw new Error(r.erro);
    expect([r.receitas, r.folhas, r.pa]).toEqual([3, 2, '2026-10']);
    const porAno = new Map(r.docs.map(d => [d.ano, d]));
    expect(porAno.get(2025)).toMatchObject({ receita: { '11': 10000, '12': 20000 }, folha: { '11': 3000, '12': 4000 }, doPdf: ['f11', 'f12', 'r11', 'r12'] });
    expect(porAno.get(2026)).toMatchObject({ receita: { '10': 30000 }, folha: { '01': 1 }, doPdf: ['r10'] });
    // só os anos da tela
    const so2026 = comOExtrato(new Map(), extratoDoPgdas(TEXTO), empresa, [2026]);
    expect('erro' in so2026 ? 0 : so2026.receitas).toBe(1);
  });

  it('recusa o PDF que não é extrato, o de outro CNPJ e o fora dos anos', () => {
    expect(comOExtrato(new Map(), extratoDoPgdas('um boleto qualquer'), empresa, [2026])).toEqual({ erro: 'Este PDF não é um extrato do PGDAS-D.' });
    expect(comOExtrato(new Map(), extratoDoPgdas(TEXTO), { codigo: 1, cnpj: '11222333000181' }, [2026])).toMatchObject({ erro: expect.stringMatching(/outro CNPJ/) });
    expect(comOExtrato(new Map(), extratoDoPgdas(TEXTO), empresa, [2030])).toMatchObject({ erro: expect.stringMatching(/nenhum mês/) });
  });
});

describe('Exportar Excel e Imprimir', () => {
  const linhas = linhasDoFatorR(planilhaFicticia(), '2026-11', '2027-01');
  const rel = relatorioDoFatorR({ empresa: { codigo: 9001, nome: 'CLINICA FICTICIA', cnpj: '99.888.777/0001-66' }, ano: 2027, linhas, hoje: fatorRDoPa(planilhaFicticia(), '2026-11') });

  it('a tabela: uma linha por mês, com a origem de cada número', () => {
    expect(rel.nome).toBe('Projeção Fator R 2027 9001');
    expect(rel.cabecalho).toContainEqual(['Fator R do PA 11/2026', '25,38% · Anexo V (receita de 11/2025 a 10/2026; folha de 11/2025 a 10/2026)']);
    expect(rel.linhas[0].slice(0, 3)).toEqual(['11/2026', '', '']);
    // o PA 01/2027 não ganha folha nova
    expect(rel.linhas[2].slice(0, 6)).toEqual(['01/2027', 50000, 'Digitado', '', '', '']);
    // o PA 11/2026 ganha a folha de 10/2026
    expect(rel.linhas[0].slice(6, 8)).toEqual([12100, '10/2026 (Digitado)']);
  });

  it('a planilha abre com os números como número', () => {
    const wb = XLSX.read(planilhaDoFatorR(rel), { type: 'array' });
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets['Fator R'], { header: 1 });
    expect(aoa[0]).toEqual(['Projeção do Fator R 2027']);
    const jan = aoa.find(l => l[0] === '01/2027') as unknown[];
    expect(jan[1]).toBe(50000);
    // a folha somada no FS12 de 01/2027 (até 2 meses antes do PA) e o Anexo
    expect(jan[11]).toBe('12/2025 a 11/2026');
    // 127.600 (12/2025 a 10/2026; 11/2026 em branco) ÷ 465.000 (2026) = 27,44%
    expect(jan[13]).toBe('V');
  });

  it('a folha A4 colore o Anexo e escapa o texto', () => {
    const html = htmlDoFatorR({ ...rel, cabecalho: [['Empresa', '<b>X</b>']] });
    expect(html).toContain('class="t aV"');
    expect(html).toContain('&lt;b&gt;X&lt;/b&gt;');
    expect(html).toContain('size:A4 landscape');
  });
});

describe('a receita por anexo, pelo extrato do mês (28/12/2026)', () => {
  const ativ = (onde: string, receita: string) => 'Valor do Débito por Tributo para a Atividade (R$): Prestação de Serviços, exceto para o exterior - ' + onde + ' Receita Bruta Informada: R$ ' + receita + ' IRPJ CSLL ';
  const texto = 'Extrato do Simples Nacional CNPJ Básico: 11.222.333 Nome Empresarial: EMPRESA FICTICIA LTDA Data de Abertura: 01/01/2020 Período de Apuração (PA): 11/2026 '
    + 'Receita Bruta do PA (RPA) - Competência 10.000,00 0,00 10.000,00 2.4) Fator r Fator r = 0,53 - Anexo III '
    + ativ('Não sujeitos ao fator “r” e tributados pelo Anexo III, sem retenção', '5.000,00') + ativ('Sujeitos ao Anexo IV, com retenção/substituição tributária de ISS', '3.000,00')
    + ativ('Sujeitos ao fator “r”, com retenção/substituição tributária de ISS', '2.000,00');
  const extrato = extratoDoPgdas(texto)!;

  it('o extrato guarda o anexo de cada atividade; a do fator r segue o Anexo do item 2.4', () => {
    expect(extrato.atividades.map(a => [a.anexo, a.receita])).toEqual([['III', 5000], ['IV', 3000], ['III', 2000]]);
    expect(extratoDoPgdas(texto.replace('0,53 - Anexo III', '0,20 - Anexo V'))!.atividades.map(a => a.anexo)).toEqual(['III', 'IV', 'V']);
  });

  it('só o mês do próprio extrato tem a divisão, e ela não muda o Fator R', () => {
    const pgdas = { meses: { '2026-10': { receita: 8000 }, '2026-11': { receita: 10000, atividades: extrato.atividades } } };
    const l = linhasDoFatorR(mesesDaEmpresa([], pgdas), '2026-10', '2026-12');
    expect(l.map(x => x.porAnexo)).toEqual([null, { fatorR: 2000, anexoDoFatorR: 'III', III: 5000, IV: 3000, outros: [] }, null]);
    expect(l[2].rbt12).toBe(18000);
  });

  it('o extrato já guardado sem o anexo usa o texto e o Anexo do PA; o que sobra vai para outros, e a soma fecha', () => {
    const atividades = [{ descricao: 'Serviços - Sujeitos ao fator “r”, sem retenção', receita: 100 }, { descricao: 'Revenda de mercadorias, exceto para o exterior', receita: 50 }];
    expect(receitaPorAnexo({ receita: 160, atividades }, 'III')).toEqual({ fatorR: 100, anexoDoFatorR: 'III', III: 0, IV: 0, outros: [{ anexo: 'I', valor: 50 }, { anexo: null, valor: 10 }] });
    expect(receitaPorAnexo({ receita: 160, atividades }, 'V')).toMatchObject({ fatorR: 100, anexoDoFatorR: 'V', III: 0 });
    expect(receitaPorAnexo({ receita: 160, atividades: [] }, 'III')).toBeNull();
  });

  it('a planilha tem as colunas do fator r, do Anexo III sem ele e do IV; a dos outros só quando há', () => {
    const rel = (atividades: { descricao: string; receita: number }[]) => {
      const linhas = linhasDoFatorR(mesesDaEmpresa([], { meses: { '2026-11': { receita: 10000, atividades } } }), '2026-10', '2026-11');
      return relatorioDoFatorR({ empresa: { codigo: 1, nome: 'X' }, ano: 2026, linhas });
    };
    const r = rel(extrato.atividades);
    const col = (n: string) => r.colunas.findIndex(c => c.rotulo === n);
    expect([r.linhas[1][col('Receita com Fator R')], r.linhas[1][col('Anexo III sem Fator R')], r.linhas[1][col('Receita Anexo IV')], r.linhas[0][col('Receita com Fator R')], col('Outros anexos')]).toEqual([2000, 5000, 3000, '', -1]);
    expect(rel([{ descricao: 'Revenda de mercadorias', receita: 10000 }]).colunas.map(c => c.rotulo)).toContain('Outros anexos');
    for (const l of r.linhas) expect(l).toHaveLength(r.colunas.length);
    const aba = XLSX.utils.sheet_to_json<unknown[]>(XLSX.read(planilhaDoFatorR(r)).Sheets['Fator R'], { header: 1 });
    expect(aba.find(x => x[0] === 'PA')).toContain('Receita Anexo IV');
  });
});
