import { describe, expect, it } from 'vitest';
import { lerPeriodo } from './whatsappPeriodo';

const HOJE = Date.UTC(2026, 11, 23, 13);
const ler = (t: string) => lerPeriodo(t, HOJE);

describe('o período que o cliente escreve (23/12/2026)', () => {
  it.each([
    ['janeiro a novembro de 2026', 'de janeiro a novembro de 2026'], ['Jan a nov', 'de janeiro a novembro de 2026'], ['jan/26 até nov/26', 'de janeiro a novembro de 2026'],
    ['01/2026 a 11/2026', 'de janeiro a novembro de 2026'], ['01 a 11/2026', 'de janeiro a novembro de 2026'], ['1 a 11 de 2026', 'de janeiro a novembro de 2026'], ['01/26 a 11/26', 'de janeiro a novembro de 2026'],
    ['01/01/2026 a 30/11/2026', 'de janeiro a novembro de 2026'], ['01/01 a 30/11', 'de janeiro a novembro de 2026'], ['1º de janeiro até 30 de novembro de 2026', 'de janeiro a novembro de 2026'],
    ['de 10/03/2026 a 15/04/2026', 'de 10/03/2026 a 15/04/2026'], ['até 30/11/2026', 'até 30/11/2026'],
    ['o período é de janeiro até o mês de novembro, ano 2026', 'de janeiro a novembro de 2026'], ['entre março e junho', 'de março a junho de 2026'],
    ['novembro', 'de novembro de 2026'], ['março de 2025', 'de março de 2025'], ['dezembro a fevereiro de 2026', 'de dezembro de 2025 a fevereiro de 2026'], ['novembro de 2025 a março', 'de novembro de 2025 a março de 2026'],
    ['janeiro, fevereiro e março', 'de janeiro a março de 2026'], ['janeiro e março de 2026', 'de janeiro e março de 2026'], ['janeiro, março e maio', 'de janeiro, março e maio de 2026'],
    ['2025', 'de 2025'], ['o ano de 2025 inteiro', 'de 2025'], ['2024 e 2025', 'de 2024 e 2025'], ['2023 a 2025', 'de 2023 a 2025'], ['ano passado', 'de 2025'], ['esse ano', 'de 2026'], ['últimos 2 anos', 'de 2024 e 2025'], ['últimos dois anos', 'de 2024 e 2025'],
    ['janeiro a junho do ano passado', 'de janeiro a junho de 2025'], ['janeiro a novembro deste ano', 'de janeiro a novembro de 2026'],
    ['últimos 3 meses', 'de setembro a novembro de 2026'], ['os últimos doze meses', 'de dezembro de 2025 a novembro de 2026'], ['mês passado', 'de novembro de 2026'], ['este mês', 'de dezembro de 2026'],
    ['1º trimestre de 2026', 'de janeiro a março de 2026'], ['segundo semestre de 2025', 'de julho a dezembro de 2025'],
    ['janeiro até agora', 'de janeiro a dezembro de 2026'], ['desde junho de 2025', 'de junho de 2025 a dezembro de 2026'], ['de 2025 até hoje', 'de janeiro de 2025 a dezembro de 2026'],
    ['de janeiro a novembro de dois mil e vinte e cinco', 'de janeiro a novembro de 2025'], ['dois mil e vinte e quatro e dois mil e vinte e cinco', 'de 2024 e 2025'], ['Janeiro de 2025.', 'de janeiro de 2025'],
    ['2025 e janeiro a novembro de 2026', 'de janeiro de 2025 a novembro de 2026'],
  ])('%s', (dito, lido) => expect(ler(dito)).toBe(lido));

  it.each(['não sei', 'tudo', 'o mais recente', 'oi', '', 'quanto custa?', '31/02/2026 a 10/03/2026', 'novembro de 2026 a janeiro de 2025', '13/2026', '4º semestre'])('não inventa: %s', t => expect(ler(t)).toBeNull());

  it('em janeiro, o mês sem ano é o que já passou', () => {
    expect(lerPeriodo('novembro', Date.UTC(2027, 0, 5, 13))).toBe('de novembro de 2026');
    expect(lerPeriodo('mês passado', Date.UTC(2027, 0, 5, 13))).toBe('de dezembro de 2026');
  });
});
