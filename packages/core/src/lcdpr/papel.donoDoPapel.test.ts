// De quem é o boleto e a NFS-e no "Conferir papéis" (28/12/2026). CNPJs, notas e valores inventados.
import { describe, expect, it } from 'vitest';
import { baseDoMes, confrontarPapeis, type Lancamento, type PaginaLida } from '.';

const FORNECEDOR = '11222333000181';

const lanc = (n: number, o: Partial<Lancamento> = {}): Lancamento => ({
  id: baseDoMes('2026-10') + n, origem: 'NF', data: '2026-10-05', documento: String(n * 100), cnpj: FORNECEDOR, fornecedor: 'PECAS FICTICIAS', categoria: '', contaDeved: '875', contaCred: '35',
  codHist: '', historico: 'x', valor: 500, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM', ...o,
});
const folha = (pagina: number, o: Partial<PaginaLida>): PaginaLida => ({
  arquivo: 'lote.pdf', pagina, tipo: 'Outro', chave: '', referencias: [], documentos: [FORNECEDOR], numero: '', valor: 500, emissao: '', vencimento: '', linha: '', referencia: '', emitente: '', ...o,
});
const nfe = (pagina: number, numero: string, o: Partial<PaginaLida> = {}) => folha(pagina, { tipo: 'NF-e', numero, emissao: '2026-10-05', ...o });
const boleto = (pagina: number, numero: string, o: Partial<PaginaLida> = {}) => folha(pagina, { tipo: 'Boleto', numero, vencimento: '2026-10-10', linha: 'linha' + pagina, ...o });
const boletosDe = (c: ReturnType<typeof confrontarPapeis>) => Object.fromEntries(c.documentos.map(d => [d.numero, d.boletos.map(b => b.numero)]));

describe('duas notas de mesmo valor do mesmo fornecedor', () => {
  const lancs = [lanc(1), lanc(2)];
  it('cada boleto vai para a nota do número dele, sem virar parcelas', () => {
    const c = confrontarPapeis([nfe(1, '100'), nfe(2, '200'), boleto(3, '200'), boleto(4, '100')], lancs, ['2026-10']);
    expect(boletosDe(c)).toEqual({ '100': ['100'], '200': ['200'] });
    expect(c.documentos.map(d => d.parcelas)).toEqual([[], []]);
  });
  it('com o número da nota dentro do número do boleto, também', () => {
    const c = confrontarPapeis([nfe(1, '100'), nfe(2, '200'), boleto(3, 'F200/1'), boleto(4, 'F100/1')], lancs, ['2026-10']);
    expect(boletosDe(c)).toEqual({ '100': ['F100/1'], '200': ['F200/1'] });
  });
  it('sem o número da nota no boleto, o segundo vai para a nota que ainda não tem boleto', () => {
    const c = confrontarPapeis([nfe(1, '100'), nfe(2, '200'), boleto(3, '55530'), boleto(4, '55531')], lancs, ['2026-10']);
    expect(boletosDe(c)).toEqual({ '100': ['55530'], '200': ['55531'] });
  });
});

describe('o boleto sem a nota no papel', () => {
  const paga = lanc(1, { id: baseDoMes('2026-09') + 1, documento: '90', data: '2026-09-10', emissao: '2026-09-08' });
  const aberta = lanc(1);
  const meses = ['2026-09', '2026-10'];
  it('casa com a nota sem pagamento, não com a já paga de mesmo valor', () => {
    const [d] = confrontarPapeis([boleto(1, '55530')], [paga, aberta], meses).documentos;
    expect([d.lancamento?.documento, d.situacao]).toEqual(['100', 'bate']);
  });
  it('com duas em aberto, fica com a mais próxima do vencimento (e a emitida depois dele não serve)', () => {
    const antiga = lanc(2, { id: baseDoMes('2026-09') + 2, documento: '80', data: '2026-09-05' });
    const depois = lanc(3, { documento: '300', data: '2026-10-20' });
    const c = confrontarPapeis([boleto(1, '55530')], [antiga, aberta, depois], meses);
    expect(c.documentos[0].lancamento?.documento).toBe('100');
  });
  it('dois boletos de mesmo valor não vão para a mesma nota em aberto', () => {
    const c = confrontarPapeis([boleto(1, '55530'), boleto(2, '55531')], [lanc(1), lanc(2)], meses);
    expect(c.documentos.map(d => d.lancamento?.documento).sort()).toEqual(['100', '200']);
  });
  it('sem nenhuma em aberto, a nota já paga continua aparecendo como marcada', () => {
    const [d] = confrontarPapeis([boleto(1, '55530', { vencimento: '2026-09-20' })], [paga], meses).documentos;
    expect([d.lancamento?.documento, d.situacao]).toEqual(['90', 'marcada']);
  });
  it('a paga é a resposta quando a única em aberto foi emitida depois do vencimento', () => {
    const [d] = confrontarPapeis([boleto(1, '55530', { vencimento: '2026-09-20' })], [paga, aberta], meses).documentos;
    expect([d.lancamento?.documento, d.situacao]).toEqual(['90', 'marcada']);
  });
});

describe('a NFS-e com o mesmo número de uma NF-e', () => {
  const pecas = lanc(1, { documento: '1520', valor: 2300 });
  const nfse = folha(1, { tipo: 'NFS-e', numero: '1520', valor: 800, emissao: '2026-10-05' });
  it('fica só no papel: não é a nota de peças', () => {
    const [d] = confrontarPapeis([nfse], [pecas], ['2026-10']).documentos;
    expect([d.lancamento, d.situacao, d.valor]).toEqual([null, 'soNoPapel', 800]);
  });
  it('a lançada à mão continua sendo achada pelo CNPJ e o número', () => {
    const aMao = lanc(2, { documento: '1520', valor: 800, origem: 'Manual' });
    const [d] = confrontarPapeis([nfse], [pecas, aMao], ['2026-10']).documentos;
    expect([d.lancamento?.id, d.situacao]).toEqual([aMao.id, 'marcada']);
  });
});
