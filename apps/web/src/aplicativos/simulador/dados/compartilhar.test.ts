import { describe, expect, it } from 'vitest';
import { codificar, decodificar, lerSalario } from './compartilhar';
import { EXEMPLOS, type TipoDoDia } from './jornadaDeTrabalho';

describe('o link com as escalas', () => {
  it('vai e volta igual', () => {
    const tipos: TipoDoDia[] = ['normal', 'ferias', 'feriado', 'atestado', 'normal', 'normal', 'normal'];
    const c = { fase: 42 as const, escalas: [{ nome: 'Caixa — João', salario: '2.500,00', acordo: true, dias: EXEMPLOS[0].dias.slice(), tipos }] };
    const volta = decodificar('#' + codificar(c));
    expect(volta).toEqual(c);
  });
  it('leva o mês e os dias mudados', () => {
    const c = { fase: 40 as const, mes: '2027-02', escalas: [{ nome: 'A', salario: '', acordo: false, dias: EXEMPLOS[0].dias.slice(), tipos: Array.from({ length: 7 }, (): TipoDoDia => 'normal'),
      mudados: { '2027-02-03': { h: ['', '', '', ''] as const, t: 'ferias' as const }, '2027-02-06': { h: ['09:00', '13:00', '', ''] as const, t: 'normal' as const } } }] };
    expect(decodificar('#' + codificar(c))).toEqual(c);
  });
  it('ignora o que não é link do simulador ou vem estragado', () => {
    expect(decodificar('')).toBeNull();
    expect(decodificar('#outra=1')).toBeNull();
    expect(decodificar('#e=@@@')).toBeNull();
    expect(decodificar('#e=bm9wZQ')).toBeNull();
  });
  it('limpa a hora que não é hora', () => {
    const c = decodificar('#' + codificar({ fase: 44, escalas: [{ nome: '', salario: '', acordo: false, dias: [['8h', '12:00', 'x', ''], ...EXEMPLOS[0].dias.slice(1)], tipos: [] }] }));
    expect(c?.escalas[0].dias[0]).toEqual(['', '12:00', '', '']);
    expect(c?.escalas[0].nome).toBe('Funcionário 1');
  });
});

describe('o salário digitado', () => {
  it('lê os jeitos comuns', () => {
    expect(lerSalario('2.500,00')).toBe(2500);
    expect(lerSalario('R$ 2.500')).toBe(2500);
    expect(lerSalario('1518,50')).toBe(1518.5);
    expect(lerSalario('')).toBe(0);
  });
});
