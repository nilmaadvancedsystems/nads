import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, EmpresaExtrator } from '../tipos';
import { chequeEspecialDoBanco } from './chequeEspecial';

const extrato = (saldoAnterior?: number): EmpresaExtrator => {
  const lancamentos = [{ data: '2026-03-02', valor: -300000, historico: 'PAG BOLETO' }, { data: '2026-03-20', valor: 100000, historico: 'PIX' }];
  const arq = (id: string, lado: 'banco' | 'sistema'): ArquivoImportado => ({ id, lado, nome: id, importadoEm: '2026-10-01T12:00:00Z', modo: 'primeira', lancamentos });
  return { nome: 'X', auditoria: [], arquivos: [{ ...arq('e', 'banco'), ...(saldoAnterior != null ? { saldoAnterior } : {}) }, arq('r', 'sistema')] };
};

describe('cheque especial com o extrato sem o saldo anterior (28/12/2026)', () => {
  it('avisa que a conta partiu do zero', () => {
    expect(chequeEspecialDoBanco(extrato(), 'b', 'b', ['2026-03']).semAbertura).toBe(true);
  });
  it('saldo anterior zero informado vale', () => {
    const ch = chequeEspecialDoBanco(extrato(0), 'b', 'b', ['2026-03']);
    expect(ch.semAbertura).toBe(false);
    expect(ch.calcula).toBe(true);
  });
  it('sem o razão do mês também avisa', () => {
    const e = extrato();
    expect(chequeEspecialDoBanco({ ...e, arquivos: e.arquivos.filter(a => a.lado === 'banco') }, 'b', 'b', ['2026-03']).semAbertura).toBe(true);
  });
});
