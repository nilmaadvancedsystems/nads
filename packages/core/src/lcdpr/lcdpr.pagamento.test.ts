// O pagamento de cada nota do LCDPR (07/12/2026: o cliente escreve na nota o dia e o banco). Notas e CNPJs fictícios.
import { describe, expect, it } from 'vitest';
import {
  baseDoMes, comContaDeCostume, configPadrao, contaDeCostume, chaveDaNota, chaveValida, dataDoPagamento, juntarNoMes, lancamentoDaChave, lancamentosDoNumero, marcarPagamento, mesDoDocumento, documentoDoMes, mesParaOndeFoi, mesVazio,
  mesDaNotaDoLancamento, partesDaChave, vieramDeOutroMes, type Lancamento, type MesDoLcdpr,
} from '.';

/** a chave com o dígito verificador certo */
function chave(semDv: string) { for (let d = 0; d < 10; d++) if (chaveValida(semDv + d)) return semDv + d; throw new Error('sem dígito'); }
const CNPJ = '11222333000181';
const monta = (o: { cnpj?: string; modelo?: string; serie?: string; numero?: string } = {}) =>
  chave('31' + '2611' + (o.cnpj || CNPJ) + (o.modelo || '55') + (o.serie || '001') + (o.numero || '000006490') + '1' + '12345678');
const NF = monta();

const lanc = (o: Partial<Lancamento> = {}): Lancamento => ({
  id: baseDoMes('2026-11') + 1, origem: 'NF', data: '2026-11-20', documento: '6490', cnpj: CNPJ, fornecedor: 'PECAS FICTICIAS', categoria: '', contaDeved: '875', contaCred: '35',
  codHist: '', historico: 'x', valor: 100, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM', ...o,
});
const mes = (competencia: string, o: Partial<MesDoLcdpr> = {}): MesDoLcdpr => ({ ...mesVazio(62, competencia), ...o });

describe('a chave do código de barras', () => {
  it('confere uma chave pública conhecida e recusa a trocada', () => {
    expect(chaveValida('52060433009911002506550120000007800267301615')).toBe(true); // a do Manual da NF-e
    expect(chaveValida('52060433009911002506550120000007800267301614')).toBe(false);
  });
  it('lê o código de barras, o QR da NFC-e e a digitada em grupos', () => {
    expect(chaveDaNota(NF)).toBe(NF);
    expect(chaveDaNota('https://portal.exemplo/qr?p=' + NF + '|2|1|1|ABC')).toBe(NF);
    expect(chaveDaNota(NF.replace(/(.{4})/g, '$1 '))).toBe(NF);
    for (const x of ['', '6490', '789100031550', NF.slice(1)]) expect(chaveDaNota(x)).toBe('');
  });
  it('o CNPJ com letras também', () => {
    const k = monta({ cnpj: '12ABC34501DE35' });
    expect(chaveDaNota(k)).toBe(k);
  });
  it('diz o mês, o fornecedor e o número', () => {
    expect(partesDaChave(NF)).toEqual({ mes: '2026-11', cnpj: CNPJ, documento: '6490', numero: '6490', cte: false });
    expect(partesDaChave(monta({ serie: '004', modelo: '57' }))).toMatchObject({ documento: '6490/4', cte: true });
  });
  it('acha o lançamento pela chave ou, no que veio do relatório, pelo CNPJ e o número', () => {
    const com = lanc({ id: 1, chave: NF }), sem = lanc({ id: 2 });
    expect(lancamentoDaChave(NF, [sem, com])).toBe(com);
    expect(lancamentoDaChave(NF, [lanc({ cnpj: '11444777000161' }), sem])).toBe(sem);
    expect(lancamentoDaChave(NF, [lanc({ origem: 'CTe' }), lanc({ chave: monta({ numero: '000000001' }) })])).toBeNull();
  });
  it('acha pelo número digitado, sem a série e os zeros', () => {
    const a = lanc({ id: 1 }), b = lanc({ id: 2, documento: '006490/4' });
    expect(lancamentosDoNumero('6490', [a, b, lanc({ documento: '16490' })])).toEqual([a, b]);
    expect(lancamentosDoNumero('', [a])).toEqual([]);
  });
});

describe('a data do pagamento', () => {
  const ler = (t: string, emissao = '2026-11-20', hoje = '2026-12-07') => dataDoPagamento(t, emissao, hoje);
  it('com e sem o ano', () => {
    for (const t of ['0512', '5/12', '05/12', '051226', '05/12/26', '05122026', '05/12/2026']) expect(ler(t)).toBe('2026-12-05');
  });
  it('a nota de dezembro paga em janeiro vai para o ano seguinte', () => expect(ler('0501', '2026-12-20', '2027-01-10')).toBe('2027-01-05'));
  it('o pagamento adiantado, mesmo virando o ano', () => {
    expect(ler('1811')).toBe('2026-11-18');
    expect(ler('2812', '2027-01-05', '2027-01-10')).toBe('2026-12-28');
  });
  it('o dia que não chegou, não existe ou está pela metade fica sem data (não vira o ano passado)', () => {
    for (const t of ['2012', '20/12/2026', '3102', '05', '051', '05122', '', 'abc']) expect(ler(t)).toBe('');
  });
});

describe('o combustível no Banco do Brasil', () => {
  const c = configPadrao();
  const conta = (contaDeved: string, ncm: string) => contaDeCostume({ contaDeved, ncm }, c);
  it('diesel, gasolina e etanol, mesmo com graxa na mesma nota', () => {
    for (const ncm of ['27101921', '27101259', '22071090', '34031900, 27101921']) expect(conta('924', ncm)).toBe('49');
  });
  it('só lubrificante, peça do posto ou nota de outra conta, não', () => {
    for (const ncm of ['27101932', '34031900', '84212300', '']) expect(conta('924', ncm)).toBe('');
    expect(conta('784', '27101921')).toBe('');
  });
  it('sem o Banco do Brasil no plano, fica como está', () => {
    const l = lanc({ contaDeved: '924', ncm: '27101921' });
    expect(comContaDeCostume([l], { ...c, planoContas: [] })[0]).toBe(l);
    expect(comContaDeCostume([l], c)[0].contaCred).toBe('49');
  });
});

describe('marcar o pagamento', () => {
  const imp = (ids: number[]) => ({ id: 'i', arquivo: 'SIEG', bytes: 0, em: '', quantos: ids.length, repetidos: 0, erro: '', ids, desfeita: '', por: '' });
  const l = lanc({ chave: NF });
  const nov = mes('2026-11', { lancamentos: [lanc({ id: l.id + 1, documento: '1' }), l], importacoes: [imp([l.id, l.id + 1])], baixadaEm: 'ontem' });
  const dez = mes('2026-12', { baixadaEm: 'ontem' });

  it('o valor corrigido na tela vale no lançamento; sem ele, fica o da nota', () => {
    const certo = marcarPagamento(nov, nov, l.id, { data: '2026-11-25', conta: '71', valor: 11697.5 })!;
    expect(certo.lancamento.valor).toBe(11697.5);
    const sem = marcarPagamento(nov, nov, l.id, { data: '2026-11-25', conta: '71' })!;
    expect(sem.lancamento.valor).toBe(l.valor);
    const zero = marcarPagamento(nov, nov, l.id, { data: '2026-11-25', conta: '71', valor: 0 })!;
    expect(zero.lancamento.valor).toBe(l.valor);
  });

  it('no mesmo mês: muda a data e o banco, guarda a da nota', () => {
    const r = marcarPagamento(nov, nov, l.id, { data: '2026-11-25', conta: '71' })!;
    expect(r.lancamento).toMatchObject({ id: l.id, data: '2026-11-25', emissao: '2026-11-20', contaCred: '71' });
    expect(r.origem.lancamentos).toHaveLength(2);
    expect(r.origem.baixadaEm).toBe('');
  });
  it('em outro mês: sai de um e entra no outro, sem sumir nem duplicar', () => {
    const r = marcarPagamento(nov, dez, l.id, { data: '2026-12-05', conta: '71' })!;
    expect(r.origem.lancamentos.map(x => x.documento)).toEqual(['1']);
    expect(r.destino.lancamentos).toEqual([{ ...l, id: baseDoMes('2026-12') + 1, data: '2026-12-05', emissao: '2026-11-20', contaCred: '71' }]);
    expect(r.origem.importacoes[0].ids).toEqual([l.id + 1]);
    expect([r.origem.baixadaEm, r.destino.baixadaEm]).toEqual(['ontem', '']);
    expect(mesParaOndeFoi(NF, r.origem)).toBe('2026-12');
    expect(mesDaNotaDoLancamento(r.lancamento, '2026-12')).toBe('2026-11');
    expect(vieramDeOutroMes(r.destino)).toHaveLength(1);
    // vai e volta do banco, e puxar do SIEG de novo não traz a nota outra vez
    const lido = mesDoDocumento(documentoDoMes(r.origem), 62, '2026-11');
    expect(juntarNoMes(lido.lancamentos, [l], lido.movidos)).toMatchObject({ entraram: [], repetidos: 1 });
    expect(mesDoDocumento(documentoDoMes(r.destino), 62, '2026-12').lancamentos[0].emissao).toBe('2026-11-20');
  });
  it('corrigir a data de volta devolve a nota ao mês dela', () => {
    const ida = marcarPagamento(nov, dez, l.id, { data: '2026-12-05', conta: '71' })!;
    const volta = marcarPagamento(ida.destino, ida.origem, ida.lancamento.id, { data: '2026-11-28', conta: '35' })!;
    expect(volta.origem.lancamentos).toEqual([]);
    expect(volta.destino.lancamentos).toHaveLength(2);
    expect(volta.lancamento).toMatchObject({ emissao: '2026-11-20', data: '2026-11-28' });
    expect(volta.destino.movidos).toEqual([]);
  });
  it('a mesma nota já no destino não fica em dobro; os feitos à mão sem número não se confundem', () => {
    expect(marcarPagamento(nov, mes('2026-12', { lancamentos: [lanc({ id: 7 })] }), l.id, { data: '2026-12-05', conta: '35' })!.destino.lancamentos).toHaveLength(1);
    const mao = lanc({ origem: 'Manual', documento: '', cnpj: '' });
    const r = marcarPagamento(mes('2026-11', { lancamentos: [mao] }), mes('2026-12', { lancamentos: [{ ...mao, id: baseDoMes('2026-12') + 1 }] }), mao.id, { data: '2026-12-05', conta: '35' })!;
    expect(r.destino.lancamentos).toHaveLength(2);
    expect(r.origem.movidos).toEqual([]);
  });
  it('o lançamento que sumiu do mês: nada', () => expect(marcarPagamento(nov, dez, 1, { data: '2026-12-05', conta: '35' })).toBeNull());
});
