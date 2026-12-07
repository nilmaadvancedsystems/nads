import { describe, expect, it } from 'vitest';
import type { ItemDrive } from '../../creditor/regras/drive';
import type { ArquivoLido } from '../tipos';
import { acharExtratoNoDrive, extratosVizinhosNoDrive, leituraDeOutroMes } from './drive';

// a 175 (Vitor, 07/12/2026): na Caixa, o "04-2026.pdf" do Drive é o extrato de maio e o "05-2026.pdf" é o de abril
const itens: ItemDrive[] = [{ i: 'e', n: 'EXTRATOS', p: 'raiz', t: 'd' }, { i: 'a', n: '2026', p: 'e', t: 'd' },
  ...['01', '02', '03', '04', '05', '06', '07', '08'].flatMap((m): ItemDrive[] => [{ i: 'm' + m, n: m, p: 'a', t: 'd' }, { i: 'b' + m, n: 'BANCÁRIOS', p: 'm' + m, t: 'd' }, { i: 'c' + m, n: 'CAIXA', p: 'b' + m, t: 'd' }, { i: 'f' + m, n: m + '-2026.pdf', p: 'c' + m, t: 'f' }])];
const conta = { nome: 'Caixa', marca: 'caixa' };
const lido = (...datas: string[]): ArquivoLido => ({ nome: 'x.pdf', lancamentos: datas.map(data => ({ data, valor: 1, historico: 'x' })), erro: null });

describe('o extrato guardado no mês errado do Drive', () => {
  it('quem diz o mês é o que está dentro do arquivo', () => {
    expect(leituraDeOutroMes(lido('2026-04-13', '2026-04-30'), '2026-05')).toBe(true);
    expect(leituraDeOutroMes(lido('2026-04-13', '2026-05-30'), '2026-05')).toBe(false);
    expect(leituraDeOutroMes({ ...lido(), semMovimento: ['2026-02'] }, '2026-03')).toBe(true);
    // sem como saber o mês, não recusa
    expect(leituraDeOutroMes({ ...lido(), semMovimento: [] }, '2026-03')).toBe(false);
    expect(leituraDeOutroMes(lido(), '2026-03')).toBe(false);
  });
  it('procura primeiro no mês que estava dentro do arquivo errado, depois nos mais perto', () => {
    expect(acharExtratoNoDrive(itens, 'raiz', '2026-05', conta).arquivo?.id).toBe('f05');
    expect(extratosVizinhosNoDrive(itens, 'raiz', '2026-05', conta, ['2026-08']).map(a => a.id)).toEqual(['f08', 'f04', 'f06', 'f03', 'f07']);
    expect(extratosVizinhosNoDrive(itens, 'raiz', '2026-01', conta).map(a => a.id)).toEqual(['f02', 'f03']);
  });
});
