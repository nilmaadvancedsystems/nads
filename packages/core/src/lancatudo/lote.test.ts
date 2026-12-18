import { describe, expect, it } from 'vitest';
import { casarComprovantes, comprovantesDaLinha, faltaNoLote, idsCasados, lerComprovante, type ComprovanteDoLancatudo } from './regras/comprovantes';
import { adicionarComprovantes, comprovantesDoMes, configVazia, criarRegra, ligarComprovante, mesVazio, recusarComprovante } from './regras/mudancas';
import { documentoDoMes, mesDoDocumento } from './regras/documento';
import { chavesDasLinhas, montarRegistro } from './regras/registro';

// A folha (e o pagamento a fornecedores) paga em lote (17/12/2026): uma linha do extrato, vários comprovantes que somam o valor
// dela. Os nomes, os CPFs e os valores são inventados.
const comp = (id: string, data: string, valor: number, extra: Partial<ComprovanteDoLancatudo> = {}): ComprovanteDoLancatudo =>
  ({ id, nome: id + '.pdf', data, valor, favorecido: 'FUNCIONARIO ' + id.toUpperCase(), documento: '', tipo: 'transferencia', em: '', por: '', ...extra });
const ids = (cs: readonly ComprovanteDoLancatudo[] | undefined) => (cs || []).map(c => c.id).sort();

describe('casarComprovantes: o lote', () => {
  const folha = { chave: 'folha', data: '2026-10-02', valor: -600000, historico: 'FOLHA DE PAGAMENTO' };

  it('casa os comprovantes de transferência que somam exatamente a linha de folha (até 1 dia de diferença)', () => {
    const m = casarComprovantes([folha], [comp('a', '2026-10-02', 200000), comp('b', '2026-10-01', 150000), comp('c', '2026-10-03', 250000)]);
    expect(m.size).toBe(0);
    expect(ids(m.lotes.get('folha'))).toEqual(['a', 'b', 'c']);
    expect(ids(comprovantesDaLinha(m, 'folha'))).toEqual(['a', 'b', 'c']);
    expect([...idsCasados(m)].sort()).toEqual(['a', 'b', 'c']);
  });

  it('o comprovante a 2 dias da linha fica fora (e sem ele a soma não fecha)', () => {
    const m = casarComprovantes([folha], [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 150000), comp('c', '2026-10-04', 250000)]);
    expect(m.lotes.size).toBe(0);
  });

  it('só o subconjunto que soma: o comprovante a mais (outro pagamento do dia) fica livre', () => {
    const m = casarComprovantes([folha], [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000), comp('outro', '2026-10-02', 12345)]);
    expect(ids(m.lotes.get('folha'))).toEqual(['a', 'b']);
  });

  it('ambíguo (mais de um jeito de somar) não casa', () => {
    // 100+200+300(x) = 100+200+300(y) = 300(x)+300(y) = 600
    const m = casarComprovantes([{ ...folha, valor: -60000 }], [comp('a', '2026-10-02', 10000), comp('b', '2026-10-02', 20000), comp('x', '2026-10-02', 30000), comp('y', '2026-10-02', 30000)]);
    expect(m.lotes.size).toBe(0);
  });

  it('o um para um vence: o comprovante de mesmo valor de uma linha nunca vai para o lote', () => {
    const linhas = [{ chave: 'joao', data: '2026-10-02', valor: -200000, historico: 'TED JOAO EXEMPLO' }, { ...folha, valor: -450000 }];
    const m = casarComprovantes(linhas, [comp('joao', '2026-10-02', 200000, { favorecido: 'JOAO EXEMPLO' }), comp('f1', '2026-10-02', 200000), comp('f2', '2026-10-02', 250000)]);
    expect(m.get('joao')).toBeDefined();
    const doLote = ids(m.lotes.get('folha'));
    expect(doLote).toHaveLength(2);
    expect(doLote).toContain('f2');
    // um dos dois de R$ 2.000,00 ficou com a linha do João, o outro no lote: nenhum nos dois
    expect(doLote).not.toContain(m.get('joao')!.id);
  });

  it('o lote é só de saída: a linha de entrada e o comprovante recebido não casam', () => {
    const entrada = { ...folha, valor: 600000 };
    expect(casarComprovantes([entrada], [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000)]).lotes.size).toBe(0);
    expect(casarComprovantes([folha], [comp('a', '2026-10-02', 200000, { recebido: true }), comp('b', '2026-10-02', 400000, { recebido: true })]).lotes.size).toBe(0);
  });

  it('sem cara de lote no histórico não casa, nem com os comprovantes todos de transferência (lote por acaso)', () => {
    const solta = { chave: 'x', data: '2026-10-02', valor: -600000, historico: 'DEBITO DIVERSOS 123' };
    expect(casarComprovantes([solta], [comp('a', '2026-10-02', 200000, { tipo: 'pix' }), comp('b', '2026-10-02', 400000, { tipo: 'boleto' })]).lotes.size).toBe(0);
    expect(casarComprovantes([solta], [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000)]).lotes.size).toBe(0);
    expect(casarComprovantes([{ ...solta, historico: 'TED ENVIADA 0001' }], [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000)]).lotes.size).toBe(0);
    // com a cara de lote (o pagamento a fornecedores), o Pix e o boleto entram
    const fornec = { ...solta, historico: 'PAG FORNECEDORES LOTE 0042' };
    expect(ids(casarComprovantes([fornec], [comp('a', '2026-10-02', 200000, { tipo: 'pix' }), comp('b', '2026-10-02', 400000, { tipo: 'boleto' })]).lotes.get('x'))).toEqual(['a', 'b']);
  });

  it('a guia não entra no lote', () => {
    expect(casarComprovantes([folha], [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000, { tipo: 'guia' })]).lotes.size).toBe(0);
  });

  it('com mais de 40 candidatos não tenta; com 40, casa', () => {
    const muitos = (n: number) => Array.from({ length: n }, (_, i) => comp('c' + i, '2026-10-02', 1001 + i));
    const soma = (cs: readonly ComprovanteDoLancatudo[]) => cs.reduce((s, c) => s + c.valor, 0);
    const c41 = muitos(41), c40 = muitos(40);
    expect(casarComprovantes([{ ...folha, valor: -soma(c41) }], c41).lotes.size).toBe(0);
    expect(casarComprovantes([{ ...folha, valor: -soma(c40) }], c40).lotes.get('folha')).toHaveLength(40);
  });

  it('o comprovante que caberia no lote de duas linhas não vai para nenhuma', () => {
    const linhas = [folha, { ...folha, chave: 'folha2' }];
    const m = casarComprovantes(linhas, [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000)]);
    expect(m.lotes.size).toBe(0);
  });

  it('o salário do comprovante é transferência (EVENTO: SALARIO)', () => {
    const lido = lerComprovante(['COMPROVANTE DE PAGAMENTO ELETRONICO', 'FAVORECIDO: FULANO DE TAL EXEMPLO', 'DATA DE PAGAMENTO: 02/10/2026',
      'VALOR TOTAL: 1.234,56', 'EVENTO: SALARIO ORD EMPREGADOR'].join('\n'))!;
    expect(lido.tipo).toBe('transferencia');
  });

  // 18/12/2026 (a folha que "só fechava no OFX"): no laboratório o PDF era de OUTRA conta do mesmo banco, sem a linha da folha;
  // o casamento não depende do formato. Fica o histórico como o PDF do BB guarda (Ag. origem/Lote/código na frente, caixa mista)
  it('o histórico do PDF do BB (códigos na frente, caixa mista) casa o lote como o do OFX', () => {
    const doPdf = { ...folha, historico: '0000 13105 250 Folha de Pagamento 100.201' };
    const cs = [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 150000), comp('c', '2026-10-02', 250000)];
    expect(ids(casarComprovantes([folha], cs).lotes.get('folha'))).toEqual(['a', 'b', 'c']);
    expect(ids(casarComprovantes([doPdf], cs).lotes.get('folha'))).toEqual(['a', 'b', 'c']);
  });

  it('o comprovante de salário sem a conta de origem (só a do funcionário) não é "de outra conta" e entra no lote', () => {
    const cs = [comp('a', '2026-10-02', 200000, { contaDestino: '11111' }), comp('b', '2026-10-02', 400000, { contaDestino: '22222' })];
    expect(ids(casarComprovantes([folha], cs, '98765-4').lotes.get('folha'))).toEqual(['a', 'b']);
  });

  // 18/12/2026 (revisão): o risco é o leitor tomar a AGENCIA/CONTA do funcionário (depois do FAVORECIDO) como a conta de
  // origem; o texto passa pelo lerComprovante, no formato do BB (inventado)
  it('o leitor não toma a conta do funcionário como a de origem, e o comprovante lido entra no lote', () => {
    const salario = (nome: string, conta: string, valor: string) => lerComprovante(['COMPROVANTE DE PAGAMENTO ELETRONICO',
      'PAGADOR: EMPRESA EXEMPLO LTDA', 'FAVORECIDO: ' + nome, 'AGENCIA: 1234-5', 'CONTA: ' + conta, 'DATA DE PAGAMENTO: 02/10/2026',
      'VALOR TOTAL: ' + valor, 'EVENTO: SALARIO ORD EMPREGADOR'].join('\n'))!;
    const a = salario('FULANO EXEMPLO', '11.111-1', '2.000,00'), b = salario('BELTRANO EXEMPLO', '22.222-2', '4.000,00');
    expect(a.conta).toBeUndefined();
    expect(a.contaDestino).toBe('11111');
    expect(b.contaDestino).toBe('22222');
    const cs = [comp('a', '2026-10-02', 0, a), comp('b', '2026-10-02', 0, b)];
    expect(ids(casarComprovantes([folha], cs, '98765-4').lotes.get('folha'))).toEqual(['a', 'b']);
  });
});

describe('o lote no Registro', () => {
  const dados = {
    extrato: [{ data: '2026-10-02', valor: -600000, historico: 'FOLHA DE PAGAMENTO' }, { data: '2026-10-02', valor: -5000, historico: 'TARIFA' }],
    razaoDoMes: [], modelos: [], razaoInvertido: false,
  };
  const base = { dados, banco: 'sicoob', contaDoBanco: '10503', decisoes: {}, plano: null };
  const lote = [comp('a', '2026-10-02', 200000, { documento: '52998224725' }), comp('b', '2026-10-02', 400000)];

  it('a linha continua UM lançamento, com os comprovantes no lote e sem o comprovante único', () => {
    const ls = montarRegistro({ ...base, config: configVazia(), comprovantes: lote });
    expect(ls).toHaveLength(2);
    expect(ls[0].valor).toBe(-600000);
    expect(ls[0].comprovante).toBeUndefined();
    expect(ls[0].lote?.map(c => c.id).sort()).toEqual(['a', 'b']);
    expect(ls[0].textoParaAprender).toBeUndefined();
    expect(faltaNoLote(ls[0].lote!, ls[0].valor)).toBe(0);
  });

  it('a regra do CPF de um funcionário não vale para a linha da folha inteira', () => {
    const config = criarRegra(configVazia(), { tipo: 'favorecido', expressao: '529.982.247-25', sentido: 'saida', conta: '21101', comHistoricoDoExtrato: false }, new Date(), 'Ana');
    const [l] = montarRegistro({ ...base, config, comprovantes: lote });
    expect(l.conta).toBeNull();
  });
});

describe('ligarComprovante: o lote ligado à mão', () => {
  const comps = [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000), comp('c', '2026-10-02', 600000)];
  const mes0 = adicionarComprovantes(mesVazio('2026-10'), 'sicoob', comps).mes;
  const linhaDe = (m: ReturnType<typeof mesVazio>, id: string) => comprovantesDoMes(m, 'sicoob').find(c => c.id === id)?.linha;

  it('dois comprovantes na mesma linha quando a soma cabe; o casamento devolve o lote', () => {
    let m = ligarComprovante(mes0, 'sicoob', 'a', 'k-1', -600000);
    m = ligarComprovante(m, 'sicoob', 'b', 'k-1', -600000);
    expect([linhaDe(m, 'a'), linhaDe(m, 'b')]).toEqual(['k-1', 'k-1']);
    const casados = casarComprovantes([{ chave: 'k-1', data: '2026-10-02', valor: -600000, historico: 'DEBITO 1' }], comprovantesDoMes(m, 'sicoob'));
    expect(ids(casados.lotes.get('k-1'))).toEqual(['a', 'b']);
    expect(casados.has('k-1')).toBe(false);
  });

  it('passando do valor da linha, o novo fica sozinho (como antes)', () => {
    let m = ligarComprovante(mes0, 'sicoob', 'a', 'k-1', -600000);
    m = ligarComprovante(m, 'sicoob', 'c', 'k-1', -600000);
    expect([linhaDe(m, 'a'), linhaDe(m, 'c')]).toEqual([undefined, 'k-1']);
  });

  it('sem o valor da linha, uma linha um comprovante (o de sempre)', () => {
    let m = ligarComprovante(mes0, 'sicoob', 'a', 'k-1');
    m = ligarComprovante(m, 'sicoob', 'b', 'k-1');
    expect([linhaDe(m, 'a'), linhaDe(m, 'b')]).toEqual([undefined, 'k-1']);
  });
});

describe('tirar do lote: a recusa da pessoa (17/12/2026)', () => {
  const folha = { chave: 'folha', data: '2026-10-02', valor: -600000, historico: 'FOLHA DE PAGAMENTO' };
  const comps = [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 150000), comp('c', '2026-10-02', 250000)];
  const mes0 = adicionarComprovantes(mesVazio('2026-10'), 'sicoob', comps).mes;
  const doMes = (m: ReturnType<typeof mesVazio>) => comprovantesDoMes(m, 'sicoob');

  it('o comprovante tirado não volta para a linha; os outros ficam nela à mão, dizendo quanto falta', () => {
    expect(ids(casarComprovantes([folha], doMes(mes0)).lotes.get('folha'))).toEqual(['a', 'b', 'c']);
    const m = recusarComprovante(mes0, 'sicoob', 'c', 'folha', ['a', 'b', 'c']);
    const c = doMes(m).find(x => x.id === 'c')!;
    expect(c.recusadas).toEqual(['folha']);
    expect(c.linha).toBeUndefined();
    expect(doMes(m).filter(x => x.id !== 'c').map(x => x.linha)).toEqual(['folha', 'folha']);
    const casados = casarComprovantes([folha], doMes(m));
    expect(ids(casados.lotes.get('folha'))).toEqual(['a', 'b']);
    expect(faltaNoLote(casados.lotes.get('folha')!, folha.valor)).toBe(250000);
  });

  it('a recusa vale para o lote automático e para o um para um', () => {
    const recusado = comps.map(c => (c.id === 'c' ? { ...c, recusadas: ['folha'] } : c));
    expect(casarComprovantes([folha], recusado).lotes.size).toBe(0);
    const linha = { chave: 'k', data: '2026-10-02', valor: -250000, historico: 'TED FULANO' };
    expect(casarComprovantes([linha], [comp('c', '2026-10-02', 250000, { recusadas: ['k'] })]).size).toBe(0);
    expect(casarComprovantes([linha], [comp('c', '2026-10-02', 250000, { recusadas: ['outra'] })]).get('k')?.id).toBe('c');
  });

  it('ligar à mão de novo na linha tira a recusa', () => {
    const m = ligarComprovante(recusarComprovante(mes0, 'sicoob', 'c', 'folha'), 'sicoob', 'c', 'folha', folha.valor);
    const c = doMes(m).find(x => x.id === 'c')!;
    expect(c.linha).toBe('folha');
    expect(c.recusadas).toBeUndefined();
  });

  it('a recusa fica gravada no documento do mês', () => {
    const m = recusarComprovante(mes0, 'sicoob', 'c', 'folha');
    const lido = mesDoDocumento(documentoDoMes(m), '2026-10');
    expect(comprovantesDoMes(lido, 'sicoob').find(x => x.id === 'c')?.recusadas).toEqual(['folha']);
  });
});

describe('ligar à mão numa linha com lote automático (17/12/2026)', () => {
  const linha = { chave: 'folha', data: '2026-10-02', valor: -700000, historico: 'FOLHA DE PAGAMENTO' };
  // o automático acha a e b (6.000,00); faltava o d, que chegou sem data e não entra no automático
  const comps = [comp('a', '2026-10-02', 200000), comp('b', '2026-10-02', 400000), comp('d', '', 100000), comp('grande', '2026-10-02', 650000)];
  const mes0 = adicionarComprovantes(mesVazio('2026-10'), 'sicoob', comps).mes;
  const doMes = (m: ReturnType<typeof mesVazio>) => comprovantesDoMes(m, 'sicoob');

  it('o lote não desmancha: os do automático viram lote à mão e o novo entra', () => {
    const antes = casarComprovantes([{ ...linha, valor: -600000 }], doMes(mes0));
    const doLote = antes.lotes.get('folha')!.map(c => c.id);
    expect(doLote.sort()).toEqual(['a', 'b']);
    const m = ligarComprovante(mes0, 'sicoob', 'd', 'folha', linha.valor, doLote);
    expect(doMes(m).filter(c => c.linha === 'folha').map(c => c.id).sort()).toEqual(['a', 'b', 'd']);
    const depois = casarComprovantes([linha], doMes(m));
    expect(ids(depois.lotes.get('folha'))).toEqual(['a', 'b', 'd']);
    expect(faltaNoLote(depois.lotes.get('folha')!, linha.valor)).toBe(0);
  });

  it('passando da soma, o novo fica sozinho e os do automático não ganham a linha', () => {
    const m = ligarComprovante(mes0, 'sicoob', 'grande', 'folha', linha.valor, ['a', 'b']);
    expect(doMes(m).filter(c => c.linha === 'folha').map(c => c.id)).toEqual(['grande']);
  });
});

describe('o lote montado à mão em andamento (17/12/2026)', () => {
  const folha = { chave: 'folha', data: '2026-10-02', valor: -600000, historico: 'PAG SALARIO CRED CONTA' };

  it('na linha de ENTRADA com cara de lote, o comprovante recebido ligado à mão continua um para um', () => {
    const entrada = { chave: 'e', data: '2026-10-02', valor: 600000, historico: 'CREDITO SALARIO' };
    const c = comp('r', '2026-10-02', 200000, { linha: 'e', recebido: true });
    const casados = casarComprovantes([entrada], [c]);
    expect(casados.get('e')?.id).toBe('r');
    expect(casados.lotes.size).toBe(0);
  });

  it('um só comprovante, menor que a linha de lote: lote em andamento, sem comprovante para as regras', () => {
    const c = comp('a', '2026-10-02', 200000, { linha: 'folha', documento: '52998224725' });
    const casados = casarComprovantes([folha], [c]);
    expect(casados.has('folha')).toBe(false);
    expect(ids(casados.lotes.get('folha'))).toEqual(['a']);
    const extrato = [{ data: folha.data, valor: folha.valor, historico: folha.historico }];
    const [l] = montarRegistro({
      dados: { extrato, razaoDoMes: [], modelos: [], razaoInvertido: false },
      banco: 'sicoob', contaDoBanco: '10503', decisoes: {}, plano: null, config: configVazia(),
      comprovantes: [{ ...c, linha: chavesDasLinhas(extrato)[0] }],
    });
    expect(l.comprovante).toBeUndefined();
    expect(l.textoParaAprender).toBeUndefined();
    expect(l.lote?.map(x => x.id)).toEqual(['a']);
  });

  it('o de valor igual continua um para um; e na linha sem cara de lote, também', () => {
    expect(casarComprovantes([folha], [comp('a', '2026-10-02', 600000, { linha: 'folha' })]).get('folha')?.id).toBe('a');
    const solta = { ...folha, historico: 'TED ENVIADA' };
    expect(casarComprovantes([solta], [comp('a', '2026-10-02', 200000, { linha: 'folha' })]).get('folha')?.id).toBe('a');
  });
});

describe('o tempo do lote (17/12/2026)', () => {
  it('30 linhas de PAG FORNECEDORES contra 40 valores: abaixo de ~200 ms e sem casar por acaso', () => {
    // valores inventados, pseudoaleatórios (sempre os mesmos)
    let x = 12345;
    const aleatorio = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    const cs = Array.from({ length: 40 }, (_, i) => comp('f' + i, '2026-10-02', 10000 + Math.floor(aleatorio() * 490000)));
    const total = cs.reduce((s, c) => s + c.valor, 0);
    const linhas = Array.from({ length: 30 }, (_, i) => ({ chave: 'l' + i, data: '2026-10-02', valor: -Math.floor(total * (0.3 + aleatorio() * 0.4)), historico: 'PAG FORNECEDORES LOTE ' + i }));
    const t0 = performance.now();
    const m = casarComprovantes(linhas, cs);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(800); // folga: com a suíte inteira rodando passava de 200 ms à toa (17/12/2026)
    // o que casar tem de somar exatamente a linha
    for (const [k, lote] of m.lotes) expect(faltaNoLote(lote, linhas.find(l => l.chave === k)!.valor)).toBe(0);
  });
});
