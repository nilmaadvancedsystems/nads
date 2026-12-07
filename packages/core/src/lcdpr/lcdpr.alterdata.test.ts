// O LCDPR transmitido, do backup do Alterdata (03/12/2026: "puxa do backup os lancamentos de anos anteriores"; "verifique
// o lcdpr que foi transmitido e resolva os problemas de leitura errada"). Fornecedores, CNPJs e valores fictícios.
import { describe, expect, it } from 'vitest';
import {
  anoDoAlterdata, comContaDosAnosAnteriores, conferirComOAlterdata, configPadrao, doMesNoAlterdata, fornecedoresDoAlterdata, numeroDaNota,
  type AnoDoAlterdata, type Lancamento, type LancamentoDoAlterdata,
} from '.';

const PECAS = '11222333000181';
const AGRO = '11444777000161';

const alt = (o: Partial<LancamentoDoAlterdata>): LancamentoDoAlterdata => ({
  data: '2026-10-05', conta: '875', contaNome: 'Maquinas Equip. Conservacao e Reparos', contrapartida: '35', contrapartidaNome: 'Caixa', valor: 100,
  historico: 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 10 PECAS FICTICIAS LTDA', documento: '10', imovel: '001', tipoLanc: '2', tipoDoc: '1', cnpj: PECAS, ...o,
});
const nads = (o: Partial<Lancamento>): Lancamento => ({
  id: 1, origem: 'NF', data: '2026-10-05', documento: '10', cnpj: PECAS, fornecedor: 'PECAS FICTICIAS LTDA', categoria: '', contaDeved: '875', contaCred: '35',
  codHist: '00066', historico: 'x', valor: 100, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM', ...o,
});
const ano = (lancs: LancamentoDoAlterdata[], a = '2026'): AnoDoAlterdata => ({ ano: a, origem: 'b', geradoEm: '', quantos: lancs.length, total: 0, lancamentos: lancs });

describe('o ano do Alterdata no banco', () => {
  it('lê o JSON do robô e deixa de fora o que não é lançamento', () => {
    const doc = { ano: '2025', origem: 'ALTERDATA_PACK[2026.12.02].bcir', geradoEm: '2026-12-03T06:00:00Z', total: 100, json: JSON.stringify([alt({ data: '2025-03-10', valor: -100 }), { data: 'x', conta: '1' }, { data: '2025-01-01' }, null]) };
    const a = anoDoAlterdata(doc);
    expect(a).toMatchObject({ ano: '2025', origem: 'ALTERDATA_PACK[2026.12.02].bcir', quantos: 1 });
    expect(a.lancamentos[0]).toMatchObject({ data: '2025-03-10', conta: '875', valor: 100, cnpj: PECAS });
  });
  it('sem documento ou com o JSON quebrado, o ano vazio', () => {
    expect(anoDoAlterdata(undefined, '2024')).toMatchObject({ ano: '2024', quantos: 0, lancamentos: [] });
    expect(anoDoAlterdata({ json: '[quebrado' }, '2024').lancamentos).toEqual([]);
  });
  it('o CPF que vier no participante não fica', () => {
    expect(anoDoAlterdata({ json: JSON.stringify([alt({ cnpj: '12345678909' })]) }).lancamentos[0].cnpj).toBe('');
  });
  it('os lançamentos de um mês', () => {
    const anos = [ano([alt({ data: '2026-09-30' }), alt({ data: '2026-10-01' }), alt({ data: '2026-10-31' })]), ano([alt({ data: '2025-10-05' })], '2025')];
    expect(doMesNoAlterdata(anos, '2026-10').map(l => l.data)).toEqual(['2026-10-01', '2026-10-31']);
    expect(doMesNoAlterdata(anos, '2024-10')).toEqual([]);
  });
});

describe('a conta do fornecedor pelo Alterdata', () => {
  const anos = [ano([
    alt({ historico: 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 10 PECAS FICTICIAS LTDA' }),
    alt({ historico: 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 11 PECAS FICTICIAS LTDA' }),
    alt({ historico: 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 12 PECAS FICTICIAS LTDA', data: '2025-01-01' }),
    alt({ cnpj: AGRO, conta: '722' }), alt({ cnpj: AGRO, conta: '812' }),
    alt({ cnpj: AGRO, conta: '224', tipoLanc: '1' }), alt({ cnpj: AGRO, conta: '224', tipoLanc: '1' }), alt({ cnpj: AGRO, conta: '224', tipoLanc: '1' }),
  ])];
  const forn = fornecedoresDoAlterdata(anos);
  it('só quem caiu na mesma conta, sem contar as receitas', () => {
    expect(forn).toHaveLength(1);
    expect(forn[0]).toMatchObject({ cnpj: PECAS, conta: '875', usos: 3, total: 3 });
  });
  it('a nota nova vai para a conta e o texto dele', () => {
    const [l] = comContaDosAnosAnteriores([nads({ contaDeved: '784', documento: '99', origemRegra: 'NCM' })], { fornecedores: forn }, configPadrao().categorias);
    expect(l).toMatchObject({ contaDeved: '875', origemRegra: 'Fornecedor', revisar: false });
    expect(l.historico).toBe('Pelo serviço/aquisiçao de peças conf nota fiscal nº 99 - PECAS FICTICIAS LTDA');
  });
});

describe('a conferência do nads com o Alterdata', () => {
  it('o número da nota', () => {
    expect(numeroDaNota('006490/1')).toBe('6490');
    expect(numeroDaNota('T4101')).toBe('4101');
    expect(numeroDaNota('')).toBe('');
  });
  it('igual, conta diferente, valor diferente e o que sobra de cada lado', () => {
    const doNads = [
      nads({ id: 1, documento: '10' }), // igual
      nads({ id: 2, documento: '11', contaDeved: '784' }), // o Alterdata pôs na 875
      nads({ id: 3, documento: '12', valor: 150 }), // o Alterdata lançou 100
      nads({ id: 4, documento: '13' }), // não foi lançado
    ];
    const doAlterdata = [
      alt({ documento: '10' }),
      // o documento em branco, mas o número está no histórico
      alt({ documento: '', historico: 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 11 PECAS FICTICIAS LTDA' }),
      alt({ documento: '12' }),
      alt({ documento: '', cnpj: '', historico: 'Pagamento de Energia Elétrica ref. 102026', conta: '966', valor: 52.91 }),
    ];
    const c = conferirComOAlterdata(doNads, doAlterdata);
    expect(c.itens.map(i => [i.nads?.id ?? null, i.resultado])).toEqual([[1, 'igual'], [2, 'conta'], [3, 'valor'], [4, 'soNads'], [null, 'soAlterdata']]);
    expect(c.contagem).toEqual({ igual: 1, conta: 1, valor: 1, outroMes: 0, soNads: 1, soAlterdata: 1 });
  });
  it('sem o CNPJ no Alterdata, acha pela nota e pelo valor', () => {
    const c = conferirComOAlterdata([nads({ documento: '6490/4043', valor: 630 })], [alt({ cnpj: '', documento: '', valor: 630, historico: 'conf nota fiscal nº 6490/4043 TAIODIESEL LTDA' })]);
    expect(c.contagem.igual).toBe(1);
  });
  it('o número da nota não casa dentro de outro número', () => {
    const c = conferirComOAlterdata([nads({ documento: '49', cnpj: '', valor: 10 })], [alt({ cnpj: '', documento: '', valor: 10, historico: 'NF 2049 e 4901' })]);
    expect(c.contagem).toMatchObject({ soNads: 1, soAlterdata: 1 });
  });
  it('a nota paga em outro mês não é erro, dos dois lados', () => {
    const dez = alt({ data: '2026-12-05', documento: '10' });
    const daPrimeira = conferirComOAlterdata([nads({})], [], { alterdata: [dez] });
    expect(daPrimeira.contagem).toMatchObject({ outroMes: 1, soNads: 0 });
    const daOutra = conferirComOAlterdata([], [dez], { nads: [nads({})] });
    expect(daOutra.contagem).toMatchObject({ outroMes: 1, soAlterdata: 0 });
    expect(daOutra.itens[0].foraDoPeriodo).toBe(true);
  });
  it('o palpite pelo valor não leva a nota certa de outro lançamento, nem vale em outro mês', () => {
    const c = conferirComOAlterdata([nads({ id: 1, documento: '99' }), nads({ id: 2, documento: '10' })], [alt({})]);
    expect(c.itens.map(i => i.resultado)).toEqual(['soNads', 'igual']);
    expect(conferirComOAlterdata([nads({ documento: '99' })], [], { alterdata: [alt({})] }).contagem).toMatchObject({ outroMes: 0, soNads: 1 });
  });
  it('cada lançamento do Alterdata casa com um só do nads', () => {
    const c = conferirComOAlterdata([nads({ id: 1 }), nads({ id: 2 })], [alt({})]);
    expect(c.contagem).toMatchObject({ igual: 1, soNads: 1 });
  });
});
