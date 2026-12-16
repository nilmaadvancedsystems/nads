// A nota paga em parcelas (09/12/2026: cada boleto com o seu "PG Sicoob" e o seu dia). Notas e CNPJs fictícios.
import { describe, expect, it } from 'vitest';
import { baseDoMes, chaveDoLancamento, dividirEmParcelas, juntarNoMes, lancamentoGuardado, mesVazio, mesParaOndeFoi, chaveValida, type Lancamento, type MesDoLcdpr } from '.';

function chave(semDv: string) { for (let d = 0; d < 10; d++) if (chaveValida(semDv + d)) return semDv + d; throw new Error('sem dígito'); }
const CNPJ = '11222333000181';
const NF = chave('31' + '2606' + CNPJ + '55' + '001' + '000009985' + '1' + '12345678');
const nota = (o: Partial<Lancamento> = {}): Lancamento => ({
  id: baseDoMes('2026-06') + 1, origem: 'NF', data: '2026-06-03', documento: '9985', cnpj: CNPJ, fornecedor: 'MAQUINAS FICTICIAS', categoria: '', contaDeved: '875', contaCred: '35',
  codHist: '', historico: 'COMPRA NF 9985', valor: 6623.32, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM', chave: NF, ...o,
});
const mes = (c: string, o: Partial<MesDoLcdpr> = {}): MesDoLcdpr => ({ ...mesVazio(62, c), ...o });
const SICOOB = '40';

describe('a nota paga em parcelas', () => {
  const junho = mes('2026-06', { lancamentos: [nota()] });
  const parcelas = [
    { valor: 2207.77, data: '2026-07-01', conta: SICOOB },
    { valor: 2207.77, data: '2026-07-29', conta: SICOOB },
    { valor: 2207.78, data: '2026-08-26', conta: SICOOB },
  ];

  it('cada parcela vai para o mês em que foi paga, com o valor, o banco, a data da nota e a marca', () => {
    const r = dividirEmParcelas([junho, mes('2026-07'), mes('2026-08')], nota().id, parcelas);
    if ('erro' in r) throw new Error(r.erro);
    const [jun, jul, ago] = ['2026-06', '2026-07', '2026-08'].map(c => r.meses.find(m => m.competencia === c)!);
    expect(jun.lancamentos).toEqual([]);
    expect(jul.lancamentos.map(l => [l.parcela, l.valor, l.data, l.contaCred, l.emissao])).toEqual([['1/3', 2207.77, '2026-07-01', SICOOB, '2026-06-03'], ['2/3', 2207.77, '2026-07-29', SICOOB, '2026-06-03']]);
    expect(ago.lancamentos.map(l => [l.parcela, l.valor, l.historico])).toEqual([['3/3', 2207.78, 'COMPRA NF 9985 - parcela 3/3']]);
    expect(jul.lancamentos.map(l => Math.floor(l.id / 1e6) === Math.floor(baseDoMes('2026-07') / 1e6))).toEqual([true, true]);
    // as duas do mesmo mês não se confundem
    expect(new Set(jul.lancamentos.map(chaveDoLancamento)).size).toBe(2);
  });

  it('o Puxar do SIEG do mês da nota não traz a nota inteira de volta', () => {
    const r = dividirEmParcelas([junho, mes('2026-07'), mes('2026-08')], nota().id, parcelas);
    if ('erro' in r) throw new Error(r.erro);
    const jun = r.meses.find(m => m.competencia === '2026-06')!;
    expect(juntarNoMes(jun.lancamentos, [nota({ id: 9 })], jun.movidos).entraram).toEqual([]);
    expect(mesParaOndeFoi(NF, jun)).toBe('2026-07');
  });

  it('a parcela sobrevive à volta do banco', () => {
    const r = dividirEmParcelas([junho, mes('2026-07'), mes('2026-08')], nota().id, parcelas);
    if ('erro' in r) throw new Error(r.erro);
    const p = r.parcelas[0];
    expect(lancamentoGuardado(JSON.parse(JSON.stringify(p)), '2026-07')).toMatchObject({ parcela: '1/3', valor: 2207.77 });
  });

  it('recusa o que não dá: uma parcela só, sem banco, o mês que não foi lido', () => {
    expect(dividirEmParcelas([junho, mes('2026-07')], nota().id, [parcelas[0]])).toMatchObject({ erro: expect.stringContaining('Uma parcela') });
    expect(dividirEmParcelas([junho, mes('2026-07')], nota().id, [parcelas[0], { ...parcelas[1], conta: '' }])).toMatchObject({ erro: expect.stringContaining('banco') });
    expect(dividirEmParcelas([junho, mes('2026-07')], nota().id, parcelas)).toMatchObject({ erro: expect.stringContaining('2026-08') });
    expect(dividirEmParcelas([mes('2026-07')], nota().id, parcelas)).toMatchObject({ erro: expect.stringContaining('não está') });
  });
});
