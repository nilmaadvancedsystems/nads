import { describe, expect, it } from 'vitest';
import { compraDoPagamento, dataIsoDoBR, historicoDePagamentoDeTitulo, historicoDoTitulo, modeloPeloLadoDoBanco, nomeDoFornecedor, tituloNoHistorico, vendaDoRecebimento } from './pagamentoDeTitulo';
import type { LancamentoDoRazao, RazaoDaConta } from './razao';

// dados sintéticos (nenhum cliente de verdade)
const linha = (data: string, valor: number, historico: string): LancamentoDoRazao => ({ data, contrapartida: '30101', nomeContrapartida: 'COMPRAS', valor, codigoHistorico: '', historico, saldo: 0 });
const razao = (ls: LancamentoDoRazao[]): RazaoDaConta => ({ lancamentos: ls, saldoInicial: 0, saldoFinal: 0, inicio: ls[0]?.data || '', fim: ls[ls.length - 1]?.data || '' });

describe('tituloNoHistorico', () => {
  it('acha a NF nas formas de sempre', () => {
    expect(tituloNoHistorico('NF 354 MADEIREIRA TESTE LTDA')).toEqual({ nf: '354', dup: '' });
    expect(tituloNoHistorico('Compra conf. NF-e nº 00354')).toEqual({ nf: '354', dup: '' });
    expect(tituloNoHistorico('NOTA FISCAL 1203/2 FORNECEDOR X')).toEqual({ nf: '1203', dup: '2' });
    expect(tituloNoHistorico('N.F. 77 DUP 3')).toEqual({ nf: '77', dup: '3' });
    expect(tituloNoHistorico('Vlr. ref. nota 88-1')).toEqual({ nf: '88', dup: '1' });
    expect(tituloNoHistorico('Compra nº 512 parcela 2/3')).toEqual({ nf: '512', dup: '2' });
  });
  it('sem número de nota, nada', () => {
    expect(tituloNoHistorico('Pagamento PIX fornecedor')).toBeNull();
    expect(tituloNoHistorico('')).toBeNull();
  });
});

describe('historicoDePagamentoDeTitulo', () => {
  it('monta o modelo do Vitor', () => {
    expect(historicoDePagamentoDeTitulo('354', '1', 'Madeireira Teste Ltda')).toBe('Pagamento de título nº 354/1 - MADEIREIRA TESTE LTDA');
  });
  it('sem a duplicata, o "?" fica para alguém pôr', () => {
    expect(historicoDePagamentoDeTitulo('354', '', 'X & Y COMERCIO')).toBe('Pagamento de título nº 354/? - X E Y COMERCIO');
  });
  it('o nome sem símbolos que o robô recusa', () => {
    expect(nomeDoFornecedor('  A*B  "C" ltda ')).toBe('A B C LTDA');
  });
  it('o texto passa na conferência do robô quando completo', () => {
    expect(/^[A-Za-zÀ-ú0-9 .,<>/()º°-]{3,200}$/.test(historicoDePagamentoDeTitulo('354', '1', 'MADEIREIRA TESTE LTDA'))).toBe(true);
    expect(/^[A-Za-zÀ-ú0-9 .,<>/()º°-]{3,200}$/.test(historicoDePagamentoDeTitulo('354', '', 'MADEIREIRA TESTE LTDA'))).toBe(false);
  });
});

describe('compraDoPagamento', () => {
  const r = razao([
    linha('2026-08-10', 1000, 'NF 100 MADEIREIRA TESTE'),
    linha('2026-08-20', 2500.5, 'NF 101 MADEIREIRA TESTE'),
    linha('2026-09-01', -1000, 'Pagamento'),
    linha('2026-10-05', 2500.5, 'NF 300 MADEIREIRA TESTE'),
  ]);
  it('a compra de valor igual, até a data do pagamento', () => {
    expect(compraDoPagamento(r, 2500.5, '2026-09-18')?.titulo).toEqual({ nf: '101', dup: '' });
    expect(compraDoPagamento(r, -1000, '2026-09-18')?.titulo.nf).toBe('100');
  });
  it('duas NFs com o mesmo valor: a pessoa escolhe', () => {
    expect(compraDoPagamento(r, 2500.5, '2026-10-30')).toBeNull();
  });
  it('sem valor igual, a única compra que comporta o pagamento (uma duplicata)', () => {
    expect(compraDoPagamento(r, 1200, '2026-09-18')?.titulo.nf).toBe('101');
    expect(compraDoPagamento(r, 900, '2026-09-18')).toBeNull();
  });
  it('dataIsoDoBR', () => {
    expect(dataIsoDoBR('18/09/2026')).toBe('2026-09-18');
    expect(dataIsoDoBR('18/9/2026')).toBe('');
  });
});

describe('o recebimento de cliente', () => {
  it('o modelo pelo lado do banco', () => {
    expect(modeloPeloLadoDoBanco(true)).toBe('pagamento');
    expect(modeloPeloLadoDoBanco(false)).toBe('recebimento');
    expect(historicoDoTitulo('recebimento', '812', '2', 'Comercial Teste Ltda')).toBe('Recebimento de clientes 812/2 - COMERCIAL TESTE LTDA');
    expect(historicoDoTitulo('pagamento', '812', '2', 'Comercial Teste Ltda')).toBe('Pagamento de título nº 812/2 - COMERCIAL TESTE LTDA');
  });
  it('a venda é a linha a débito no razão do cliente', () => {
    const r = razao([linha('2026-08-10', -1500, 'NF 812 COMERCIAL TESTE'), linha('2026-08-11', 1500, 'NF 999 devolução')]);
    expect(vendaDoRecebimento(r, 1500, '2026-09-01')?.titulo.nf).toBe('812');
    expect(compraDoPagamento(r, 1500, '2026-09-01')?.titulo.nf).toBe('999');
  });
});
