// O nome exato do balancete vence a conta aprendida de um nome só parecido (28/12/2026). Nomes e valores inventados.
import { describe, expect, it } from 'vitest';
import type { Titulo } from '../tipos';
import { decisoesAprendidas } from './aprendizado';
import { cruzarPeloBalancete } from './clientes';

const t = (sacado: string): Titulo => ({ id: 1, sacado, nossoNumero: '1', nf: '10', valor: 10, mora: 0, desconto: 0, outros: 0 } as Titulo);
const conta = (codigo: string, nome: string) => ({ codigo, nome });
const ap = (chave: string, c: string) => ({ [chave]: { conta: c, nome: chave.toUpperCase(), em: '' } });
const cruzar = (sacado: string, contas: { codigo: string; nome: string }[], a = {}) => cruzarPeloBalancete([t(sacado)], contas, a)[0];

describe('o nome exato no balancete', () => {
  const contas = [conta('100', 'MARIA SILVA'), conta('200', 'ANA MARIA SILVA')];
  it('vence a conta aprendida do nome que o contém, também nas decisões automáticas', () => {
    const c = cruzar('MARIA SILVA', contas, ap('ana maria silva', '200'));
    expect([c.situacao, c.linha?.contrapartida, !!c.aprendida]).toEqual(['ok', '100', false]);
    expect(decisoesAprendidas([t('MARIA SILVA')], [c], ap('ana maria silva', '200'), {})).toEqual({});
  });
  it('a aprendida do mesmo nome continua vencendo', () => {
    expect(cruzar('MARIA SILVA', contas, ap('maria silva', '300')).linha?.contrapartida).toBe('300');
  });
  it('o nome só parecido no balancete deixa valer a aprendida', () => {
    const c = cruzar('PADARIA PAO DOCE CENTRO', [conta('100', 'PADARIA PAO DOCE')], ap('padaria pao doce centro norte', '200'));
    expect([c.linha?.contrapartida, c.aprendida]).toEqual(['200', true]);
  });
  it('nome que só começa igual (SILVA × SILVANO) não é exato', () => {
    const c = cruzar('JOSE CARLOS SILVA', [conta('100', 'JOSE CARLOS SILVANO')], ap('jose carlos silva pereira', '200'));
    expect(c.linha?.contrapartida).toBe('200');
  });
  it('sem conta no balancete, a aprendida do nome cortado continua', () => {
    expect(cruzar('MERCADO BOA VISTA', [conta('100', 'OUTRO CLIENTE')], ap('mercado boa vista ltda', '200')).linha?.contrapartida).toBe('200');
  });
});
