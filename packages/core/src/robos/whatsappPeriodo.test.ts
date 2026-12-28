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

// As 50 personas de teste (23/12/2026): o que elas escreveram e a Sona leu pela metade, errado ou não leu.
describe('o período das 50 personas (23/12/2026)', () => {
  it.each([
    // erro de digitação: "de janero a junio" virava só 01/2026, e "primero semestre de 2026", o ano inteiro
    ['de janero a junio', 'de 01/2026 a 06/2026'], ['janero a junio de 2026', 'de 01/2026 a 06/2026'], ['primero semestre de 2026', 'de 01/2026 a 06/2026'], ['jan/jun 2026', 'de 01/2026 a 06/2026'],
    ['nao, e de julio a desenbro de 2026', 'de 07/2026 a 12/2026'], ['julio a desenbro', 'de 07/2026 a 12/2026'], ['semestre pasado', 'de 01/2026 a 06/2026'], ['ano pasado', 'de 01/2025 a 12/2025'], ['mes pasado', 'de 11/2026'], ['trimestre pasado', 'de 07/2026 a 09/2026'],
    ['agosot a otubro', 'de 08/2026 a 10/2026'], ['setenbro a dezenbro', 'de 09/2026 a 12/2026'], ['feverero de 25', 'de 02/2025'], ['fevreiro a marso', 'de 02/2026 a 03/2026'], ['segundo semeste de 25', 'de 07/2025 a 12/2025'], ['de marso a setenbro de 2026', 'de 03/2026 a 09/2026'],
    // as formas de quem escreve como no balanço
    ['1º tri de 26', 'de 01/2026 a 03/2026'], ['3T25', 'de 07/2025 a 09/2025'], ['1T/2026', 'de 01/2026 a 03/2026'], ['4T2025', 'de 10/2025 a 12/2025'], ['T1 2026', 'de 01/2026 a 03/2026'], ['2º sem 25', 'de 07/2025 a 12/2025'], ['1 sem 2026', 'de 01/2026 a 06/2026'], ['2S25', 'de 07/2025 a 12/2025'], ['tri passado', 'de 07/2026 a 09/2026'], ['1o trim 2026', 'de 01/2026 a 03/2026'],
    // "de janeiro até ontem" virava só 01/2026
    ['até ontem', 'de 01/2026 a 12/2026'], ['até hoje', 'de 01/2026 a 12/2026'], ['de janeiro até ontem', 'de 01/2026 a 12/2026'], ['não, é de janeiro de 2026 até ontem', 'de 01/2026 a 12/2026'], ['de janeiro de 2025 a ontem', 'de 01/2025 a 12/2026'],
    ['ano passado', 'de 01/2025 a 12/2025'], ['esse ano', 'de 01/2026 a 12/2026'], ['os dois últimos anos', 'de 01/2024 a 12/2025'], ['o exercício anterior', 'de 01/2025 a 12/2025'], ['exercício findo em 31/12/2025', 'de 01/2025 a 12/2025'],
    // com a data junto, o "desde que abriu" dá para ler
    ['desde que abriu em março de 2024', 'de 03/2024 a 12/2026'], ['desde a abertura da empresa, em março de 2019, até ontem', 'de 03/2019 a 12/2026'], ['desde que abriu a empresa, em 2023', 'de 01/2023 a 12/2026'],
    // a correção na mesma mensagem: vale o que vem depois
    ['de janeiro a março, não, até junho', 'de 01/2026 a 06/2026'], ['janeiro a março, aliás até junho', 'de 01/2026 a 06/2026'], ['janeiro a março, digo, a junho', 'de 01/2026 a 06/2026'], ['de janeiro a junho, não, até março', 'de 01/2026 a 03/2026'],
    ['de janeiro a março de 2025, não, até junho', 'de 01/2025 a 06/2025'], ['de janeiro a março de 2025, não, abril a junho', 'de 04/2025 a 06/2025'], ['2025, não, 2024', 'de 01/2024 a 12/2024'], ['primeiro semestre, não, até agosto', 'de 01/2026 a 08/2026'],
    ['de janeiro a dezembro de 2025, ou melhor, só o segundo semestre', 'de 07/2025 a 12/2025'], ['janeiro a março e não abril', 'de 01/2026 a 03/2026'], ['de janeiro a março não tem movimento, quero de abril a junho', 'de 04/2026 a 06/2026'],
    // o que parece ponta do período e não é continua lido
    ['balancete de 2025 a pedido do banco', 'de 01/2025 a 12/2025'], ['de novembro até amanhã', 'de 11/2026'], ['falei com julio sobre 2025', 'de 01/2025 a 12/2025'], ['de 2025, não precisa do balanço', 'de 01/2025 a 12/2025'],
  ])('%s', (dito, lido) => expect(ler(dito)).toBe(lido));

  // não dá para saber, ou só uma ponta foi lida: ela pergunta de novo, nunca chuta
  it.each(['desde que abriu', 'a auditoria está cobrando o balancete desde que a empresa abriu', 'desde a abertura', 'desde que abriu até 2025', 'desde sempre', 'fev a abriu', 'de abriu a junho', 'de janeiro a xunho',
    'os dois anos', 'hm não sei, talvez os dois anos', 'esse sem nota', 'quero falar com o Julio', 'falar com o Augusto', 'outro balancete', 'eu aposto que sim', 'preciso do balancete até hoje', 'maior', 'mais um mês', 'junto com o balanço', '10t25'])('não inventa: %s', t => expect(ler(t)).toBeNull());

  it('quem corrige só o fim fica com o começo que já estava anotado', () => {
    expect(lerPeriodo('Na verdade preciso até 11/2026, pode corrigir?', HOJE, 'de 01/2024 a 12/2025')).toBe('de 01/2024 a 11/2026');
    expect(lerPeriodo('não, até junho', HOJE, 'de 01/2025 a 03/2025')).toBe('de 01/2025 a 06/2025');
    expect(lerPeriodo('até fevereiro', HOJE, 'de 11/2025 a 03/2026')).toBe('de 11/2025 a 02/2026');
    expect(lerPeriodo('até ontem', HOJE, 'de 03/2026 a 06/2026')).toBe('de 03/2026 a 12/2026');
    // o fim antes do começo anotado, ou o período inteiro de novo: a regra de sempre
    expect(lerPeriodo('até 03/2024', HOJE, 'de 06/2026 a 09/2026')).toBe('de 01/2024 a 03/2024');
    expect(lerPeriodo('até março', HOJE, 'de 06/2026')).toBe('de 01/2026 a 03/2026');
    expect(lerPeriodo('2025', HOJE, 'de 06/2026 a 09/2026')).toBe('de 01/2025 a 12/2025');
  });
  it('"até ontem" no dia 1º ainda é o mês que acabou', () => {
    expect(lerPeriodo('até ontem', Date.UTC(2027, 0, 1, 13))).toBe('de 01/2026 a 12/2026');
    expect(lerPeriodo('de outubro até ontem', Date.UTC(2027, 0, 1, 13))).toBe('de 10/2026 a 12/2026');
    expect(lerPeriodo('de outubro até hoje', Date.UTC(2027, 0, 1, 13))).toBe('de 10/2026 a 01/2027');
  });
});
