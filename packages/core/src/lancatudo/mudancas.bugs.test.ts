// Bugs do grupo "mudancas" (17/12/2026).
import { describe, expect, it } from 'vitest';
import type { ComprovanteDoLancatudo } from './regras/comprovantes';
import { adicionarComprovantes, comprovantesDoMes, mesVazio } from './regras/mudancas';

const comp = (id: string, extra: Partial<ComprovanteDoLancatudo> = {}): ComprovanteDoLancatudo =>
  ({ id, nome: 'comprovante.pdf', data: '2026-09-05', valor: 10000, favorecido: '', documento: '', tipo: 'pix', em: '', por: '', ...extra });

describe('B7: comprovantes diferentes com o mesmo nome, valor e dia', () => {
  it('dois arquivos do Drive diferentes entram os dois', () => {
    const a = comp('c1', { driveId: 'D1', favorecido: 'FAVORECIDO A' });
    const b = comp('c2', { driveId: 'D2', favorecido: 'FAVORECIDO B' });
    const r = adicionarComprovantes(mesVazio('2026-09'), 'sicoob', [a, b]);
    expect(r.entraram).toBe(2);
    expect(comprovantesDoMes(r.mes, 'sicoob').map(c => c.favorecido)).toEqual(['FAVORECIDO A', 'FAVORECIDO B']);
  });
  it('o mesmo arquivo do computador (sem driveId) enviado duas vezes entra uma vez só', () => {
    const r = adicionarComprovantes(mesVazio('2026-09'), 'sicoob', [comp('c1'), comp('c2')]);
    expect(r.entraram).toBe(1);
  });
  it('o mesmo arquivo do Drive duas vezes entra uma vez só', () => {
    const r = adicionarComprovantes(mesVazio('2026-09'), 'sicoob', [comp('c1', { driveId: 'D1' }), comp('c2', { driveId: 'D1' })]);
    expect(r.entraram).toBe(1);
  });
});
