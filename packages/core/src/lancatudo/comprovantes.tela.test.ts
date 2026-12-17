// 17/12/2026: o que a tela precisa para ler dois comprovantes da mesma página: a parte e o identificador ficam gravados e
// voltam do banco, e o 2º comprovante da página não é tratado como o mesmo arquivo.
import { describe, expect, it } from 'vitest';
import { adicionarComprovantes, comprovantesDoMes, documentoDoMes, identificadorDoComprovante, mesDoDocumento, mesVazio, repartirComprovantes, type ComprovanteDoLancatudo } from './index';

const comp = (id: string, extra: Partial<ComprovanteDoLancatudo> = {}): ComprovanteDoLancatudo =>
  ({ id, nome: 'boletos.pdf', driveId: 'D1', pagina: 1, data: '2026-03-05', valor: 10000, favorecido: 'FORNECEDOR INVENTADO', documento: '', tipo: 'boleto', em: '', por: '', ...extra });

describe('comprovantes de uma mesma página', () => {
  it('o index exporta o repartir e o identificador', () => {
    expect(typeof repartirComprovantes).toBe('function');
    expect(typeof identificadorDoComprovante).toBe('function');
  });
  it('a parte entra na chave de "já estava": o 2º da página não some, o mesmo 1º não entra duas vezes', () => {
    const r = adicionarComprovantes(mesVazio('2026-03'), 'sicoob', [comp('a', { parte: 0 }), comp('b', { parte: 1 }), comp('c', { parte: 0 })]);
    expect(r.entraram).toBe(2);
    expect(comprovantesDoMes(r.mes, 'sicoob').map(c => c.parte)).toEqual([0, 1]);
  });
  it('a parte 0 e o identificador sobrevivem à ida e volta pelo banco', () => {
    const r = adicionarComprovantes(mesVazio('2026-03'), 'sicoob', [comp('a', { parte: 0, identificador: 'barras:123' }), comp('b', { parte: 1, identificador: 'barras:456' })]);
    const volta = comprovantesDoMes(mesDoDocumento(documentoDoMes(r.mes), '2026-03'), 'sicoob');
    expect(volta.map(c => [c.parte, c.identificador])).toEqual([[0, 'barras:123'], [1, 'barras:456']]);
  });
  it('sem parte nem identificador: nada a mais no comprovante lido do banco', () => {
    const r = adicionarComprovantes(mesVazio('2026-03'), 'sicoob', [comp('a')]);
    const [c] = comprovantesDoMes(mesDoDocumento(documentoDoMes(r.mes), '2026-03'), 'sicoob');
    expect('parte' in c).toBe(false);
    expect('identificador' in c).toBe(false);
  });
});
