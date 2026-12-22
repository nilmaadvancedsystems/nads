import { describe, expect, it } from 'vitest';
import { chavesEmUso, lidasDoTexto, linhaLida, reuniaoAntiga, type EstadoDaCaixa } from './lidasDaCaixa';

describe('as lidas da caixa de entrada', () => {
  it('a lida e a arquivada contam; a que voltou para não lida, não', () => {
    expect([...lidasDoTexto(JSON.stringify({ lidas: ['a1', 'a2'], naoLidas: ['a2'], arquivadas: ['m3r'] }))]).toEqual(['a1', 'm3r']);
  });
  it('sem nada guardado, ou texto estragado: nenhuma', () => {
    expect(lidasDoTexto(null).size).toBe(0);
    expect(lidasDoTexto('{').size).toBe(0);
  });
});

describe('a linha lida', () => {
  const estado = (o: Partial<EstadoDaCaixa> = {}): EstadoDaCaixa => ({ lidas: [], naoLidas: [], arquivadas: [], arquivadasEm: {}, desde: '2026-12-01T00:00:00.000Z', ...o });
  const ANTES = '2026-12-20T10:00:00.000Z', DEPOIS = '2026-12-23T10:00:00.000Z';
  it('a que a pessoa fez não sobe o sino, a não ser que espere algo dela ou que ela volte para não lida', () => {
    expect(linhaLida({ chave: 'a1', em: DEPOIS, pendente: false, minha: true }, estado())).toBe(true);
    expect(linhaLida({ chave: 'a1', em: DEPOIS, pendente: true, minha: true }, estado())).toBe(false);
    expect(linhaLida({ chave: 'a1', em: DEPOIS, pendente: false, minha: true }, estado({ naoLidas: ['a1'] }))).toBe(false);
    expect(linhaLida({ chave: 'a1', em: DEPOIS, pendente: false }, estado())).toBe(false);
  });
  it('a lida na chave de antes continua lida; mudou depois, volta como não lida', () => {
    const l = { chave: 'r1|aprovada|x', antigas: ['r1'], pendente: false };
    expect(chavesEmUso({ ...l, em: ANTES }, estado({ lidas: ['r1'] }))).toEqual(['r1']);
    expect(linhaLida({ ...l, em: ANTES }, estado({ lidas: ['r1'] }))).toBe(true);
    expect(linhaLida({ ...l, em: DEPOIS }, estado({ lidas: ['r1'] }))).toBe(false);
  });
  it('a reunião antiga entra como lida; a de hoje em diante ou mudada depois, não', () => {
    expect(reuniaoAntiga('2026-12-05T10:00:00.000Z', '2026-11-28T09:00', '2026-12-22')).toBe(true);
    expect(reuniaoAntiga('2026-12-05T10:00:00.000Z', '2026-12-22T09:00', '2026-12-22')).toBe(false);
    expect(reuniaoAntiga(DEPOIS, '2026-11-28T09:00', '2026-12-24')).toBe(false);
    expect(linhaLida({ chave: 'r1', em: '2026-12-05T10:00:00.000Z', pendente: true, vista: true }, estado())).toBe(true);
    expect(linhaLida({ chave: 'r1', em: DEPOIS, pendente: false, vista: true }, estado({ naoLidas: ['r1'] }))).toBe(false);
  });
  it('o grupo é lido quando todos os itens estão lidos: encolher não muda, entrar outro sim', () => {
    const e = estado({ lidas: ['q1', 'q2', 'q3'] });
    expect(linhaLida({ chave: 'qg', partes: ['q1', 'q2'], pendente: true, em: DEPOIS }, e)).toBe(true);
    expect(linhaLida({ chave: 'qg', partes: ['q1', 'q4'], pendente: true, em: DEPOIS }, e)).toBe(false);
  });
});
