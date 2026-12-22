import { describe, expect, it } from 'vitest';
import { repetirParaBaixo } from './useJanelaDoDigitado';
import { comODigitadoDepois, entregaDefis, valorDaCelula } from './useModuloDefis';

describe('quais empresas a DEFIS mostra', () => {
  it('só as do Simples; sem regime no cadastro, também', () => {
    expect(['Simples', '', 'Presumido', 'Real', 'MEI', 'Física', 'Isentas'].filter(entregaDefis)).toEqual(['Simples', '']);
  });
});

describe('repetir o valor nos meses vazios', () => {
  it('desce o último digitado e não mexe no mês que vem do Alterdata', () => {
    expect(repetirParaBaixo(['', '800,00', '', '', '900,00', ''], [0, 0, 0, 750, 0, 0])).toEqual(['', '800,00', '800,00', '', '900,00', '900,00']);
  });
});

describe('a planilha enquanto remonta', () => {
  it('mostra o que foi digitado depois dela; o apagado fica vazio e o resto não muda', () => {
    const celula = (coluna: number, texto: string) => ({ coluna, texto, numero: true, colunas: 1, linhas: 1 });
    const abas = [{ nome: 'DRE', colunas: [], totalDeLinhas: 3, linhas: [{ numero: 3, altura: 20, celulas: [celula(0, '10,00'), celula(1, '20,00'), celula(2, '30,00')] }] }];
    const textos = comODigitadoDepois(abas, { 'DRE!B3': 20 }, { 'DRE!A3': 1234.5 })[0].linhas[0].celulas.map(c => c.texto);
    expect(textos).toEqual(['1.234,50', '', '30,00']);
    expect(comODigitadoDepois(abas, { 'DRE!B3': 20 }, { 'DRE!B3': 20 })).toBe(abas);
  });
});

describe('o que se digita na célula da planilha', () => {
  it('número, texto do sócio e percentual; vazio volta o valor calculado', () => {
    expect(valorDaCelula('DRE!AF3', '1.234,50')).toBe(1234.5);
    expect(valorDaCelula('DRE!AF3', '-80')).toBe(-80);
    expect(valorDaCelula('DRE!AF3', '0')).toBe(0);
    expect(valorDaCelula('DRE!AF3', '  ')).toBeNull();
    expect(valorDaCelula('Distribuição de Lucro!B36', ' Ana Souza ')).toBe('Ana Souza');
    expect(valorDaCelula('Distribuição de Lucro!D36', '50')).toBe(0.5);
    expect(valorDaCelula('Distribuição de Lucro!D36', '33,33')).toBe(0.3333);
    expect(valorDaCelula('Distribuição de Lucro!D36', '0,5')).toBe(0.5);
  });
});
