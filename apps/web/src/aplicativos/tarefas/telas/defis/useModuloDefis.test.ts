import { defis, empresas } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { camposDe, comAJanela, comOMexido, mexer, repetirParaBaixo, type Mexidos } from './useJanelaDoDigitado';
import { nomesCurtos } from './resumoDoAnoPdf';
import { anoDeAbertura, apareceNaDefis, comODigitadoDepois, deixouOSimples, entregaDefis, textoNoCampo, valorDaCelula } from './useModuloDefis';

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
  it('a troca de regime sem data não tira a empresa da lista', () => {
    const { cadastroVazio, definirRegime } = empresas.cadastro;
    const novo = cadastroVazio('EMPRESA EXEMPLO', 1);
    const troca = (c: typeof novo, em: string) => definirRegime(c, 'Presumido', 'Ana', new Date(em));
    const simples = definirRegime(novo, 'Simples', 'Ana', new Date('2024-05-10T12:00:00Z'));
    expect(['2027-01-10T12:00:00Z', '2026-07-10T12:00:00Z', '2026-01-10T12:00:00Z'].map(em => deixouOSimples(troca(simples, em), [''], 2027))).toEqual([true, true, false]);
    // o regime que estava era o da lista do escritório ou o do Entregas
    expect([['Simples'], ['', 'Simples'], ['Real']].map(l => deixouOSimples(troca(novo, '2027-01-10T12:00:00Z'), l, 2027))).toEqual([true, true, false]);
    // o Entregas mudou e o cadastro não escolheu nada: resta a lista
    expect([deixouOSimples(undefined, ['Simples', 'Presumido'], 2027), deixouOSimples(undefined, ['Presumido'], 2027), deixouOSimples(novo, [''], 2027)]).toEqual([true, false, false]);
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
    expect(repetirParaBaixo(['800,00', '0,00', ''], [0, 500, 0])).toEqual(['800,00', '0,00', '800,00']);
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

describe('o campo ao abrir a célula digitada', () => {
  it('mostra o zero e as casas do percentual; o que não foi digitado fica como está', () => {
    const P = 'Distribuição de Lucro!D36';
    const celulas = { 'DRE!AF5': 0, 'DRE!AF6': 80, [P]: valorDaCelula(P, '33,3333') as number };
    expect(['DRE!AF5', 'DRE!AF6', 'DRE!AF7', P].map(c => textoNoCampo(celulas, c))).toEqual(['0,00', undefined, undefined, '33,3333%']);
    expect(valorDaCelula(P, textoNoCampo(celulas, P)!)).toBe(celulas[P]);
  });
});

describe('duas pessoas na mesma janela', () => {
  const nada: Mexidos = { aluguel: [], parcelamento: [] };
  const antes = defis.lerDigitado({ aluguel: { '01': 1000 } });
  const digitar = (m: Mexidos, i: number, v: string) => mexer(camposDe(antes), m, 'aluguel', comOMexido(camposDe(antes), m).aluguel.map((x, k) => (k === i ? v : x)));
  it('salvar não apaga o que a outra gravou enquanto isso', () => {
    const daOutra = defis.lerDigitado({ aluguel: { '01': 1100 }, parcelamento: { '05': 300, '06': 300 }, celulas: { 'DRE!AF6': 70 } });
    expect(comAJanela(daOutra, digitar(nada, 1, '1.000,00'))).toEqual({ aluguel: { '01': 1100, '02': 1000 }, parcelamento: { '05': 300, '06': 300 }, celulas: { 'DRE!AF6': 70 } });
  });
  it('o mês que voltou ao valor gravado não conta como mexido', () => {
    expect(digitar(digitar(nada, 0, '5,00'), 0, '1.000,00').aluguel[0]).toBeUndefined();
    expect(digitar(nada, 0, '').aluguel[0]).toBe('');
  });
});

describe('a janela do aluguel e do parcelamento', () => {
  const d = defis.lerDigitado({ aluguel: { '01': 500, '02': 600 }, celulas: { 'DRE!AF5': 900, 'DRE!AF6': 0, 'DRE!N3': 40, 'DRE!AI5': 1 } });
  it('mostra o que foi digitado direto na planilha', () => {
    expect(camposDe(d).aluguel.slice(0, 4)).toEqual(['500,00', '600,00', '900,00', '0,00']);
    expect(comAJanela(d, camposDe(d))).toEqual(d);
  });
  it('apagar o zero digitado volta o valor calculado', () => {
    const campos = camposDe(d);
    campos.aluguel[3] = '';
    expect('DRE!AF6' in comAJanela(d, campos).celulas).toBe(false);
  });
  it('o mês mudado na janela vale no lugar da célula; os outros ficam', () => {
    const campos = camposDe(d);
    campos.aluguel[2] = '1.000,00';
    campos.aluguel[1] = '';
    expect(comAJanela(d, campos)).toEqual({ aluguel: { '01': 500, '03': 1000 }, parcelamento: {}, celulas: { 'DRE!AF6': 0, 'DRE!N3': 40, 'DRE!AI5': 1 } });
  });
});
