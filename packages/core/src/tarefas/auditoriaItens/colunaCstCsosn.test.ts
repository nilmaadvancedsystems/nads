import { describe, expect, it } from 'vitest';
import { auditarItem } from './index';

// os dados são inventados
describe('a coluna conjunta CST/CSOSN (lida como CSOSN)', () => {
  it('o valor que não é CSOSN vale como CST', () => {
    const st = auditarItem({ ncm: '01012100', descricao: 'ITEM A', csosn: '060' });
    expect([st.st, st.origemSt]).toEqual([true, 'documento']);
    const normal = auditarItem({ ncm: '25232910', descricao: 'ITEM B', csosn: '000' });
    expect([normal.st, normal.origemSt]).toEqual([false, 'documento']);
  });
  it('o CSOSN de verdade continua CSOSN', () => {
    expect(auditarItem({ ncm: '01012100', descricao: 'ITEM C', csosn: '500' }).st).toBe(true);
    expect(auditarItem({ ncm: '25232910', descricao: 'ITEM D', csosn: '102' }).st).toBe(false);
  });
  it('com o dígito da origem na frente, 0500 é o CSOSN 500 e 0102 o 102', () => {
    expect(auditarItem({ ncm: '01012100', descricao: 'ITEM E', csosn: '0500' }).st).toBe(true);
    expect(auditarItem({ ncm: '25232910', descricao: 'ITEM F', csosn: '0102' }).st).toBe(false);
  });
});
