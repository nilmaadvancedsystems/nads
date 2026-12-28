import { describe, expect, it } from 'vitest';
import { linhasDoExtrato, separarJaImportadas } from './banco';

const pix = { data: '2026-11-10', valor: 50000, historico: 'PIX RECEBIDO - OUTRA IF' };
const daApi = (historico = 'PIX RECEB.OUTRA IF', conta = 'pj') => linhasDoExtrato([{ ...pix, historico }], 'Sicoob', 'api_' + conta + '_2026-11', conta);
const doArquivo = (n = 1, conta = 'pj') => linhasDoExtrato(Array.from({ length: n }, () => pix), 'Sicoob', 'i_1', conta);

describe('o arquivo importado depois que a API já trouxe o mês (28/12/2026)', () => {
  it('a linha da API conta como "já estava"', () => {
    expect(separarJaImportadas(doArquivo(), daApi())).toEqual({ novas: [], repetidas: doArquivo() });
  });
  it('uma para uma: duas entradas iguais no mesmo dia continuam sendo duas', () => {
    const r = separarJaImportadas(doArquivo(2), daApi());
    expect([r.repetidas.length, r.novas.length]).toEqual([1, 1]);
    // importado de novo, com a nova já gravada: nada entra
    expect(separarJaImportadas(doArquivo(2), [...daApi(), ...r.novas]).novas).toEqual([]);
  });
  it('a linha da API que já bateu pelo id não vale por duas', () => {
    const r = separarJaImportadas(doArquivo(2), daApi(pix.historico));
    expect([r.repetidas.length, r.novas.length]).toEqual([1, 1]);
  });
  it('outra conta, outro sentido, outro dia ou linha de arquivo não contam', () => {
    expect(separarJaImportadas(doArquivo(), daApi('X', 'pf')).novas.length).toBe(1);
    expect(separarJaImportadas(doArquivo(), daApi().map(l => ({ ...l, tipo: 'S' as const }))).novas.length).toBe(1);
    expect(separarJaImportadas(doArquivo(), daApi().map(l => ({ ...l, data: '2026-11-11' }))).novas.length).toBe(1);
    expect(separarJaImportadas(doArquivo(), daApi().map(l => ({ ...l, importacao: 'i_0' }))).novas.length).toBe(1);
  });
});
