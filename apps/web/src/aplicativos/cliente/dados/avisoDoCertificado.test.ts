// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { adiarRenovacao, linkDaRenovacao, pedeRenovacao } from './avisoDoCertificado';

const cert = (validoAte: string) => ({ tipo: 'A1' as const, titular: 'Padaria & Cia Ltda', validoAte });
const hoje = new Date(2026, 11, 30, 9), agora = hoje.getTime(), DIA = 86_400_000;

describe('o aviso do certificado vencido', () => {
  beforeEach(() => localStorage.clear());
  it('só depois de vencido: no último dia ainda vale', () => {
    expect([null, cert('2027-01-10'), cert('2026-12-30'), cert('2026-12-29')].map(c => pedeRenovacao('t1', c, hoje, agora))).toEqual([false, false, false, true]);
  });
  it('adiado volta em 7 dias, e só naquela empresa', () => {
    const c = cert('2026-12-20');
    adiarRenovacao('t1', c, agora);
    expect(pedeRenovacao('t1', c, hoje, agora + 6 * DIA)).toBe(false);
    expect(pedeRenovacao('t1', c, hoje, agora + 8 * DIA)).toBe(true);
    expect(pedeRenovacao('t2', c, hoje, agora)).toBe(true);
  });
  it('o certificado seguinte, quando vencer, avisa mesmo com o anterior adiado', () => {
    adiarRenovacao('t1', cert('2026-12-20'), agora);
    expect(pedeRenovacao('t1', cert('2026-12-28'), hoje, agora)).toBe(true);
  });
  it('o guardado estragado não derruba a tela', () => {
    localStorage.setItem('nads-area-cliente|certificado-vencido', '[1');
    expect(pedeRenovacao('t1', cert('2026-12-20'), hoje, agora)).toBe(true);
  });
  it('a conversa abre no número certo, com a mensagem inteira', () => {
    const u = new URL(linkDaRenovacao(cert('2026-12-20')));
    expect(u.origin + u.pathname).toBe('https://wa.me/553899120008');
    expect(u.searchParams.get('text')).toBe('Olá! Vim pela Nilma Contabilidade. O certificado digital da empresa Padaria & Cia Ltda venceu em 20/12/2026 e quero renovar.');
  });
});
