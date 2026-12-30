import { describe, expect, it } from 'vitest';
import { abonar, alternarExtra, cadastroDeExemplo, calcularHoras, dadosDoExpert, editarMarcas, enviarAoBanco, htmlDasFolhas, importarBatidas, lancamentoNoDia, lerRelogio, limparAjuste, minutosDe, montarFolha, type AjusteDoDia, type CadastroDoPonto, type LancamentoDoBanco, type MesDoPonto } from '.';

const h = (t: string) => t.split(' ').map((x) => minutosDe(x) ?? 0);
/** 2026-03-02 é segunda. Horário 07:00 11:00 13:00 18:00 (9 h). */
const SEG = '2026-03-02';
function folha(batidas: Record<string, string>, o: { ajustes?: Record<string, AjusteDoDia>; banco?: LancamentoDoBanco[]; mudar?: (c: CadastroDoPonto) => void; fim?: string } = {}) {
  const c = cadastroDeExemplo('2026-03-31');
  o.mudar?.(c);
  const mes: MesDoPonto = { batidas: { 1: Object.fromEntries(Object.entries(batidas).map(([d, t]) => [d, h(t)])) }, ajustes: { 1: o.ajustes ?? {} } };
  const funcionario = c.funcionarios[0]!;
  return montarFolha({ cadastro: c, funcionario, inicio: SEG, fim: o.fim ?? SEG, mes: () => mes, banco: o.banco ?? [] });
}
const dia = (...a: Parameters<typeof folha>) => folha(...a).dias[0]!;
const ATM = cadastroDeExemplo('').justificativas[0]!;

describe('o dia', () => {
  it('no horário, com a tolerância de 10 minutos, dá a carga cheia', () => {
    expect(dia({ [SEG]: '07:08 11:00 13:00 18:07' })).toMatchObject({ trabalhadas: 540, descontos: 0, extras: 0, incompleto: false });
  });
  it('passou da tolerância, conta tudo: atraso e extra', () => {
    expect(dia({ [SEG]: '07:15 11:00 13:00 18:30' })).toMatchObject({ trabalhadas: 525, descontos: 15, extras: 30, perExtra: [{ per: 50, minutos: 30 }] });
  });
  it('sem a batida do fim, o dia fica incompleto', () => {
    expect(dia({ [SEG]: '07:00 11:00 13:00' })).toMatchObject({ trabalhadas: 240, descontos: 300, incompleto: true });
  });
  it('a pausa a mais: pela posição, como o Expert; reconhecida, só desconta a pausa', () => {
    const b = { [SEG]: '07:00 09:40 09:50 11:00 13:00 18:00' };
    const expert = dia(b);
    expect(expert.sobrando).toBe(true);
    expect(expert.descontos).toBeGreaterThan(60);
    expect(dia(b, { mudar: (c) => { c.definicoes[0]!.pausas = 'reconhecer'; } })).toMatchObject({ trabalhadas: 530, descontos: 10, extras: 0 });
  });
});

describe('o que o escritório faz no dia', () => {
  it('abonar o dia inteiro zera o desconto', () => {
    const d = dia({});
    expect(d.descontos).toBe(540);
    expect(dia({}, { ajustes: { [SEG]: abonar(d, d.itens, ATM) } })).toMatchObject({ descontos: 0, abonadas: 540, trabalhadas: 0 });
  });
  it('abonar a pausa tira a pausa da conta', () => {
    const b = { [SEG]: '07:00 09:40 09:50 11:00 13:00 18:00' }, mudar = (c: CadastroDoPonto) => { c.definicoes[0]!.pausas = 'reconhecer'; };
    const d = dia(b, { mudar });
    expect(dia(b, { mudar, ajustes: { [SEG]: abonar(d, d.itens, ATM) } })).toMatchObject({ descontos: 0, abonadas: 10, trabalhadas: 530 });
  });
  it('editar põe a sigla só na batida que mudou e guarda a original', () => {
    const d = dia({ [SEG]: '07:00 11:00 13:00' });
    const novo = dia({ [SEG]: '07:00 11:00 13:00' }, { ajustes: { [SEG]: editarMarcas(d, h('07:00 11:00 13:00 18:00'), 'ESQ') } });
    expect(novo).toMatchObject({ trabalhadas: 540, descontos: 0, originais: h('07:00 11:00 13:00') });
    expect(novo.ajuste?.siglas).toEqual([null, null, null, 'ESQ']);
  });
  it('desconsiderar a extra e voltar', () => {
    const b = { [SEG]: '07:00 11:00 13:00 19:00' }, d = dia(b), sem = dia(b, { ajustes: { [SEG]: alternarExtra(d, 3) } });
    expect([d.extras, sem.extras]).toEqual([60, 0]);
    expect(limparAjuste(alternarExtra(sem, 3))).toBeNull();
  });
  it('o banco de horas leva a extra; pago, sai do saldo e continua fora da folha', () => {
    const b = { [SEG]: '07:00 11:00 13:00 19:00' }, l = enviarAoBanco('1', SEG, dia(b).itens[0]!, 'x', 'Teste');
    expect(folha(b, { banco: [l] }).totais).toMatchObject({ extras: 0, bancoGeral: 60 });
    expect(folha(b, { banco: [{ ...l, liquidado: true }] }).totais).toMatchObject({ extras: 0, bancoGeral: 0 });
  });
  it('o dia corrigido depois do envio: o item continua no banco, com os minutos de antes', () => {
    const l = enviarAoBanco('1', SEG, dia({ [SEG]: '07:00 11:00 13:00 19:00' }).itens[0]!, 'x', 'Teste');
    const d = dia({ [SEG]: '07:00 11:00 13:00 18:30' }, { banco: [l] });
    expect(d.itens[0]).toMatchObject({ tipo: 'extra', minutos: 30 });
    expect(lancamentoNoDia([l], '1', d, d.itens[0]!)).toBe(l);
    expect(lancamentoNoDia([{ ...l, liquidado: true }], '1', d, d.itens[0]!)?.liquidado).toBe(true);
    expect(lancamentoNoDia([l], '2', d, d.itens[0]!)).toBeUndefined();
    // a batida a mais mudou o lugar da extra: o único que sobrou é ela; o já pago não se liga pelo palpite
    expect(lancamentoNoDia([{ ...l, posicao: 5 }], '1', d, d.itens[0]!)?.id).toBe('x');
    expect(lancamentoNoDia([{ ...l, posicao: 5, liquidado: true }], '1', d, d.itens[0]!)).toBeUndefined();
  });
  it('atraso e saída do mesmo par: enviar um não faz o outro parecer enviado', () => {
    const horario = (t: string) => ({ [SEG]: t });
    const d = dia(horario('07:00 11:00 13:15 17:40')), [atraso, saida] = [d.itens.find((i) => i.tipo === 'atraso')!, d.itens.find((i) => i.tipo === 'saida')!];
    const l = enviarAoBanco('1', SEG, atraso, 'x', 'Teste');
    expect(lancamentoNoDia([l], '1', d, atraso)).toBe(l);
    expect(lancamentoNoDia([l], '1', d, saida)).toBeUndefined();
    // corrigido o atraso, a saída segue livre
    const novo = dia(horario('07:00 11:00 13:30 17:40'));
    expect(novo.itens.map((i) => [i.tipo, lancamentoNoDia([l], '1', novo, i)?.id])).toEqual([['atraso', 'x'], ['saida', undefined]]);
  });
});

it('a falta na semana tira o domingo', () => {
  const b = Object.fromEntries(['03', '04', '05'].map((d) => [`2026-03-${d}`, '07:00 11:00 13:00 18:00']));
  const t = folha({ ...b, '2026-03-06': '07:00 11:00 13:00 17:00' }, { fim: '2026-03-08' }).totais;
  expect(t).toMatchObject({ diasFalta: 1, diasDsrDescontado: 1, dsrDescontado: 440, descontos: 980 });
});

describe('o arquivo do relógio', () => {
  const texto = 'ID\tNome\tTempo\r\n1\t\tSetor\t2026-03-02 06:57:29\t1\t\r\n1\t\tSetor\t2026-03-02 06:57:40\t1\t\r\n1\t\tSetor\t2026-03-03 00:30:00\t1\t\r\n';
  const pedido = { inicio: SEG, fim: '2026-03-03', funcionarios: ['1'] };
  it('lê as batidas e não repete o mesmo minuto', () => {
    const l = lerRelogio(texto);
    expect(l).toMatchObject({ inicio: SEG, fim: '2026-03-03', linhasRuins: 0 });
    const r = importarBatidas({}, cadastroDeExemplo(''), l, { ...pedido, modo: 'normal' });
    expect(r).toMatchObject({ novas: 2, meses: { '2026-03': { batidas: { 1: { [SEG]: [417], '2026-03-03': [30] } } } } });
  });
  it('com a virada, a batida da madrugada é do dia anterior', () => {
    const c = cadastroDeExemplo('');
    c.horarios[0]!.virada = 180;
    expect(importarBatidas({}, c, lerRelogio(texto), { ...pedido, modo: 'normal' }).meses['2026-03']?.batidas['1']).toEqual({ [SEG]: [417, 1470] });
  });
  it('normal mantém o ajuste; apagar troca tudo do período', () => {
    const antes = { '2026-03': { batidas: { 1: { [SEG]: [500] } }, ajustes: { 1: { [SEG]: { perExtra: 70 } } } } };
    const com = (modo: 'normal' | 'apagar') => importarBatidas(antes, cadastroDeExemplo(''), lerRelogio(texto), { ...pedido, modo }).meses['2026-03'];
    expect(com('normal')).toMatchObject({ batidas: { 1: { [SEG]: [417, 500] } }, ajustes: { 1: { [SEG]: { perExtra: 70 } } } });
    expect(com('apagar')).toMatchObject({ batidas: { 1: { [SEG]: [417] } }, ajustes: { 1: {} } });
  });
});

it('o banco do Expert vira o formato do nads', () => {
  const d = dadosDoExpert({
    funcionarios: [{ idfuncionario: 7, nomefuncionario: 'Fulano', datadeadmissao: '02/01/2024', idescala: 1, iddefinicoes: 1 }],
    marcacoes: [{ idusuario: 7, dataehora: '2026-03-02 07:01:00' }],
    banco_horas: [{ idbh: 1, idfuncionario: 7, data: '02/03/2026', valor: '01:30', tipo_valor: 'NEGATIVO', marc: 1 }],
  });
  expect(d.cadastro.funcionarios[0]).toMatchObject({ id: '7', nome: 'Fulano', admissao: '2024-01-02' });
  expect(d.meses['2026-03']?.batidas).toEqual({ 7: { [SEG]: [421] } });
  expect(d.banco[0]).toMatchObject({ minutos: -90, origem: 'desconto', liquidado: false });
});

it('a calculadora soma e subtrai', () => {
  expect(calcularHoras('08:00 + 01:30 - 00:15')).toBe(555);
  expect(calcularHoras('8h')).toBeNull();
});

it('a folha impressa escapa o que foi digitado', () => {
  const c = cadastroDeExemplo('2026-03-31');
  c.funcionarios[0]!.observacao = '<b>oi</b>';
  const f = montarFolha({ cadastro: c, funcionario: c.funcionarios[0]!, inicio: SEG, fim: SEG, mes: () => undefined, banco: [] });
  expect(htmlDasFolhas(c, [f], true)).toContain('&lt;b&gt;oi&lt;/b&gt;');
});
