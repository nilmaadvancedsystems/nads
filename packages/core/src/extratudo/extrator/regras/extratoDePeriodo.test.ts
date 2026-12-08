import { describe, expect, it } from 'vitest';
import type { ItemDrive } from '../../creditor/regras/drive';
import type { ArquivoImportado, ArquivoLido } from '../tipos';
import { acharExtratoNoDrive, noPeriodoDoNome } from './drive';
import { empresaNova, releituraPerderiaMes, relerExtrato } from './importacao';

// a 49 (Vitor, 08/12/2026): o setembro só no "09-2026 A 10-2026.pdf" da pasta 10, e o Bigcard como se fosse o Bradesco de julho
const pasta = (m: string, banco: string, ...arqs: string[]): ItemDrive[] => [{ i: 'm' + m, n: m, p: 'a', t: 'd' }, { i: 'b' + m, n: 'BANCÁRIOS', p: 'm' + m, t: 'd' },
  { i: 'c' + m, n: banco, p: 'b' + m, t: 'd' }, ...arqs.map((n): ItemDrive => ({ i: n, n, p: 'c' + m, t: 'f' }))];
const itens: ItemDrive[] = [{ i: 'e', n: 'EXTRATOS', p: 'raiz', t: 'd' }, { i: 'a', n: '2026', p: 'e', t: 'd' },
  ...pasta('07', 'BIGCARD', '07-2026.pdf'), ...pasta('10', 'BRADESCO', '09-2026 A 10-2026.pdf', '10-2026.pdf')];
const achar = (m: string) => acharExtratoNoDrive(itens, 'raiz', m, { nome: 'Bradesco', marca: 'bradesco', conta: '0003671-4' });

describe('o extrato de um período no Drive', () => {
  it('acha o mês que está só no PDF do período, em qualquer pasta, e o do mês sozinho continua na frente', () => {
    expect(achar('2026-09').arquivo?.nome).toBe('09-2026 A 10-2026.pdf');
    expect(achar('2026-10').arquivo?.nome).toBe('10-2026.pdf');
    expect(achar('2026-08').situacao).toBe('nada');
  });
  it('lê o período do nome, também na virada do ano', () => {
    expect(noPeriodoDoNome('10-2025 A 03-2026.pdf', '2026-01')).toBe(true);
    expect(noPeriodoDoNome('10-2025 A 03-2026.pdf', '2026-04')).toBe(false);
    expect(noPeriodoDoNome('10-2026.pdf', '2026-10')).toBeNull();
  });
  it('a operadora de cartão em BANCÁRIOS não é o extrato do banco', () => {
    expect(achar('2026-07').situacao).toBe('nada');
  });
});

describe('a leitura velha com o ano errado', () => {
  const l = (data: string) => ({ data, valor: 1, historico: data });
  const velho = (...datas: string[]): ArquivoImportado => ({ id: 'x', nome: '01-2026.pdf', lado: 'banco', importadoEm: '2026-10-20T20:17:56.952Z', modo: 'primeira', leitor: 5, lancamentos: datas.map(l) });
  const novo: ArquivoLido = { nome: '01-2026.pdf', erro: null, lancamentos: ['2026-01-02', '2026-01-05', '2026-01-30'].map(l) };
  const dez = ['2025-12-31', '2025-12-31', '2025-12-31'];
  it('é trocada pela que tem o mês do nome', () => {
    const a = velho(...dez, '2027-12-31', '2028-01-31');
    expect(releituraPerderiaMes(a, novo)).toBe(false);
    expect(relerExtrato({ ...empresaNova('49'), arquivos: [a] }, 'x', novo, new Date()).arquivos[0].lancamentos.map(y => y.data)).toEqual(['2026-01-02', '2026-01-05', '2026-01-30']);
  });
  it('sem ano impossível, ou com a leitura nova de outro mês, fica a de antes', () => {
    expect(releituraPerderiaMes(velho(...dez), novo)).toBe(true);
    expect(releituraPerderiaMes(velho(...dez, '2028-01-31'), { ...novo, lancamentos: [l('2026-02-02')] })).toBe(true);
  });
});
