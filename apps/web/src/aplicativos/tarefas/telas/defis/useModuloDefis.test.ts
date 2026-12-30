import { defis } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { camposDe, comAJanela, repetirParaBaixo } from './useJanelaDoDigitado';
import { nomesCurtos } from './resumoDoAnoPdf';
import { anoDeAbertura, apareceNaDefis, comODigitadoDepois, entregaDefis, valorDaCelula } from './useModuloDefis';

describe('quais empresas a DEFIS mostra', () => {
  it('só as do Simples; sem regime no cadastro, também', () => {
    expect(['Simples', '', 'Presumido', 'Real', 'MEI', 'Física', 'Isentas'].filter(entregaDefis)).toEqual(['Simples', '']);
  });
});

describe('a virada do ano', () => {
  it('quem saiu do Simples em janeiro ainda aparece; quem não foi no ano passado, não', () => {
    const regime = (c?: string) => (c && c < '2027-01' ? 'Simples' : 'Presumido');
    expect(apareceNaDefis(regime, 2027)).toBe(true);
    expect(apareceNaDefis(regime, 2028)).toBe(false);
    expect(apareceNaDefis(() => '', 2027)).toBe(true);
  });
  it('até março abre no ano que se entrega; o ano do endereço vale', () => {
    expect([new Date(2027, 0, 5), new Date(2027, 2, 31), new Date(2027, 3, 1)].map(d => anoDeAbertura(d, null))).toEqual([2026, 2026, 2027]);
    expect(['2027-02', '2026-11', '2019-01', 'x'].map(c => anoDeAbertura(new Date(2027, 1, 1), c))).toEqual([2027, 2026, 2026, 2026]);
  });
});

it('dois sócios com o mesmo primeiro e último nome não ficam iguais no PDF', () => {
  expect(nomesCurtos(['MARIA APARECIDA EXEMPLO SANTOS', 'MARIA DAS GRACAS EXEMPLO SANTOS', 'JOAO DE TAL EXEMPLO'])).toEqual(['MARIA A. E. SANTOS', 'MARIA G. E. SANTOS', 'JOAO EXEMPLO']);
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
    expect(valorDaCelula('Distribuição de Lucro!D36', '1')).toBe(0.01);
    expect(valorDaCelula('Distribuição de Lucro!D36', '100')).toBe(1);
  });
  it('conta ou texto não vira outro número; o sinal vale também depois do R$', () => {
    for (const t of ['100+50', '=100+50', '1.250,50+300,00', 'abc', '-']) expect(valorDaCelula('DRE!AI5', t)).toBeUndefined();
    expect(['R$ -80,00', '-R$ 80,00', '(80)', 'R$ 1.080,5', '80.5'].map(t => valorDaCelula('DRE!AI5', t))).toEqual([-80, -80, -80, 1080.5, 80.5]);
  });
});

describe('a janela do aluguel e do parcelamento', () => {
  const d = defis.lerDigitado({ aluguel: { '01': 500, '02': 600 }, celulas: { 'DRE!AF5': 900, 'DRE!AF6': 0, 'DRE!N3': 40, 'DRE!AI5': 1 } });
  it('mostra o que foi digitado direto na planilha', () => {
    expect(camposDe(d).aluguel.slice(0, 4)).toEqual(['500,00', '600,00', '900,00', '']);
    expect(comAJanela(d, camposDe(d))).toEqual(d);
  });
  it('o mês mudado na janela vale no lugar da célula; os outros ficam', () => {
    const campos = camposDe(d);
    campos.aluguel[2] = '1.000,00';
    campos.aluguel[1] = '';
    expect(comAJanela(d, campos)).toEqual({ aluguel: { '01': 500, '03': 1000 }, parcelamento: {}, celulas: { 'DRE!AF6': 0, 'DRE!N3': 40, 'DRE!AI5': 1 } });
  });
});
