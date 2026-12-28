import { describe, expect, it } from 'vitest';
import { CARENCIA_DO_PEDACO, idDoPedaco, novaVersao, pedacosParaApagar } from './partes';

describe('os pedaços que dá para apagar (28/12/2026: uma gravação apagava os pedaços da outra)', () => {
  const agora = Date.parse('2026-12-28T12:00:00Z');
  const velha = novaVersao(agora - 2 * CARENCIA_DO_PEDACO);
  const doBanco = novaVersao(agora - 3 * CARENCIA_DO_PEDACO);
  const subindo = novaVersao(agora - 1000);

  it('o que o documento principal aponta fica, por velho que seja', () => {
    const ids = [idDoPedaco('saidas', doBanco, 0), idDoPedaco('saidas', doBanco, 1)];
    expect(pedacosParaApagar(ids, { saidas: { versao: doBanco, partes: 2, qtd: 10 } }, agora)).toEqual([]);
  });

  it('o que ninguém aponta: o velho sai, o recém-subido (de outra pessoa) fica', () => {
    const ids = [idDoPedaco('saidas', velha, 0), idDoPedaco('saidas', subindo, 0), idDoPedaco('entradas', velha, 0)];
    expect(pedacosParaApagar(ids, {}, agora)).toEqual([ids[0], ids[2]]);
  });

  it('o número além da quantidade de pedaços apontada também sai', () => {
    const ids = [idDoPedaco('saidas', velha, 0), idDoPedaco('saidas', velha, 1)];
    expect(pedacosParaApagar(ids, { saidas: { versao: velha, partes: 1, qtd: 1 } }, agora)).toEqual([ids[1]]);
  });

  it('a versão no formato de antes (a hora sem zeros à esquerda) e o id sem hora saem', () => {
    const antiga = (agora - 2 * CARENCIA_DO_PEDACO).toString(36) + 'ab12';
    const ids = [idDoPedaco('saidas', antiga, 0), 'sem_versao'];
    expect(pedacosParaApagar(ids, {}, agora)).toEqual(ids);
  });

  it('a versão nova começa pela hora em 8 letras', () => {
    expect(parseInt(novaVersao(agora).slice(0, 8), 36)).toBe(agora);
    expect(parseInt(novaVersao(5).slice(0, 8), 36)).toBe(5);
  });
});
