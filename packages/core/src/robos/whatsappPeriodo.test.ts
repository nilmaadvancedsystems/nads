import { describe, expect, it } from 'vitest';
import { lerPeriodo } from './whatsappPeriodo';

const HOJE = Date.UTC(2026, 11, 23, 13);
const ler = (t: string) => lerPeriodo(t, HOJE);

describe('o período que o cliente escreve (23/12/2026)', () => {
  it.each([
    ['janeiro a novembro de 2026', 'de 01/2026 a 11/2026'], ['Jan a nov', 'de 01/2026 a 11/2026'], ['jan/26 até nov/26', 'de 01/2026 a 11/2026'],
    ['01/2026 a 11/2026', 'de 01/2026 a 11/2026'], ['01 a 11/2026', 'de 01/2026 a 11/2026'], ['1 a 11 de 2026', 'de 01/2026 a 11/2026'], ['01/26 a 11/26', 'de 01/2026 a 11/2026'],
    ['01/01/2026 a 30/11/2026', 'de 01/2026 a 11/2026'], ['01/01 a 30/11', 'de 01/2026 a 11/2026'], ['1º de janeiro até 30 de novembro de 2026', 'de 01/2026 a 11/2026'],
    ['de 10/03/2026 a 15/04/2026', 'de 10/03/2026 a 15/04/2026'], ['até 30/11/2026', 'até 30/11/2026'],
    ['o período é de janeiro até o mês de novembro, ano 2026', 'de 01/2026 a 11/2026'], ['entre março e junho', 'de 03/2026 a 06/2026'],
    ['novembro', 'de 11/2026'], ['março de 2025', 'de 03/2025'], ['dezembro a fevereiro de 2026', 'de 12/2025 a 02/2026'], ['novembro de 2025 a março', 'de 11/2025 a 03/2026'],
    ['janeiro, fevereiro e março', 'de 01/2026 a 03/2026'], ['janeiro e março de 2026', 'de 01/2026 e 03/2026'], ['janeiro, março e maio', 'de 01/2026, 03/2026 e 05/2026'],
    ['2025', 'de 01/2025 a 12/2025'], ['o ano de 2025 inteiro', 'de 01/2025 a 12/2025'], ['2024 e 2025', 'de 01/2024 a 12/2025'], ['2023 a 2025', 'de 01/2023 a 12/2025'], ['ano passado', 'de 01/2025 a 12/2025'], ['esse ano', 'de 01/2026 a 12/2026'], ['últimos 2 anos', 'de 01/2024 a 12/2025'], ['últimos dois anos', 'de 01/2024 a 12/2025'],
    ['janeiro a junho do ano passado', 'de 01/2025 a 06/2025'], ['janeiro a novembro deste ano', 'de 01/2026 a 11/2026'],
    ['últimos 3 meses', 'de 09/2026 a 11/2026'], ['os últimos doze meses', 'de 12/2025 a 11/2026'], ['mês passado', 'de 11/2026'], ['este mês', 'de 12/2026'],
    ['1º trimestre de 2026', 'de 01/2026 a 03/2026'], ['segundo semestre de 2025', 'de 07/2025 a 12/2025'],
    ['janeiro até agora', 'de 01/2026 a 12/2026'], ['desde junho de 2025', 'de 06/2025 a 12/2026'], ['de 2025 até hoje', 'de 01/2025 a 12/2026'],
    ['de janeiro a novembro de dois mil e vinte e cinco', 'de 01/2025 a 11/2025'], ['dois mil e vinte e quatro e dois mil e vinte e cinco', 'de 01/2024 a 12/2025'], ['Janeiro de 2025.', 'de 01/2025'],
    ['2025 e janeiro a novembro de 2026', 'de 01/2025 a 11/2026'],
    // o que o Vitor testou ("treina isso nele") e os parecidos; hoje é dezembro de 2026, e o semestre está terminando
    ['Último semestre', 'de 07/2026 a 12/2026'], ['do ultimo semetre', 'de 07/2026 a 12/2026'], ['semestre passado', 'de 01/2026 a 06/2026'], ['semestre anterior', 'de 01/2026 a 06/2026'], ['esse semestre', 'de 07/2026 a 12/2026'], ['semestre atual', 'de 07/2026 a 12/2026'],
    ['último semestre de 2025', 'de 07/2025 a 12/2025'], ['último semestre do ano passado', 'de 07/2025 a 12/2025'], ['1° semestre', 'de 01/2026 a 06/2026'], ['primeiro semestre do ano de 2025', 'de 01/2025 a 06/2025'], ['segunda metade do ano', 'de 07/2026 a 12/2026'], ['os dois últimos semestres', 'de 01/2026 a 12/2026'], ['últimos dois semestres', 'de 01/2026 a 12/2026'],
    ['último trimestre', 'de 10/2026 a 12/2026'], ['trimestre passado', 'de 07/2026 a 09/2026'], ['3º trimestre', 'de 07/2026 a 09/2026'], ['1º e 2º trimestre de 2025', 'de 01/2025 a 06/2025'], ['primeiro ao terceiro trimestre', 'de 01/2026 a 09/2026'], ['primeiro trimestre e segundo trimestre de 2025', 'de 01/2025 a 06/2025'], ['último bimestre', 'de 11/2026 a 12/2026'], ['2º quadrimestre de 2026', 'de 05/2026 a 08/2026'],
    ['6 meses', 'de 06/2026 a 11/2026'], ['os seis últimos meses', 'de 06/2026 a 11/2026'], ['um ano', 'de 12/2025 a 11/2026'], ['últimos 90 dias', 'de 09/2026 a 11/2026'], ['últimos 3 meses de 2025', 'de 10/2025 a 12/2025'], ['primeiros seis meses do ano', 'de 01/2026 a 06/2026'], ['mês retrasado', 'de 10/2026'],
    ['mês 10', 'de 10/2026'], ['mês 1 a 6 de 2025', 'de 01/2025 a 06/2025'], ['do mês 01 ao mês 11', 'de 01/2026 a 11/2026'], ['1 a 11', 'de 01/2026 a 11/2026'], ['11 2026', 'de 11/2026'], ['01 2026 a 11 2026', 'de 01/2026 a 11/2026'],
    ['até novembro', 'de 01/2026 a 11/2026'], ['até 11/2025', 'de 01/2025 a 11/2025'], ['do começo do ano até novembro', 'de 01/2026 a 11/2026'], ['início do ano passado até agora', 'de 01/2025 a 12/2026'], ['do início ao fim de 2025', 'de 01/2025 a 12/2025'],
    ['ano todo', 'de 01/2026 a 12/2026'], ['ano de 25', 'de 01/2025 a 12/2025'], ['janero a novenbro', 'de 01/2026 a 11/2026'],
  ])('%s', (dito, lido) => expect(ler(dito)).toBe(lido));

  it.each(['não sei', 'tudo', 'o mais recente', 'oi', '', 'quanto custa?', '31/02/2026 a 10/03/2026', 'novembro de 2026 a janeiro de 2025', '13/2026', '4º semestre', 'último', 'semestre', 'mês 14'])('não inventa: %s', t => expect(ler(t)).toBeNull());

  it('em janeiro, o mês sem ano é o que já passou', () => {
    expect(lerPeriodo('novembro', Date.UTC(2027, 0, 5, 13))).toBe('de 11/2026');
    for (const [dito, lido] of [['último semestre', 'de 07/2026 a 12/2026'], ['segundo semestre', 'de 07/2026 a 12/2026'], ['último trimestre', 'de 10/2026 a 12/2026'], ['o ano todo', 'de 01/2026 a 12/2026']]) expect(lerPeriodo(dito!, Date.UTC(2027, 0, 5, 13))).toBe(lido);
    expect(lerPeriodo('último semestre', Date.UTC(2026, 9, 5, 13))).toBe('de 01/2026 a 06/2026');   // em outubro, o que já fechou
    expect(lerPeriodo('mês passado', Date.UTC(2027, 0, 5, 13))).toBe('de 12/2026');
  });
});
