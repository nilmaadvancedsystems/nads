import { describe, expect, it } from 'vitest';
import { conta, empresa, linha, nota, servico } from '../__legado__/fixtures';
import { marcarNotaNaoContabil } from '../acoes';
import { chaveNaturezaNota, chaveNota } from './cfop';
import { conferirConta, conferirSoAsNotas, linhaDaTabela, linhasForaDoContabil, podeNaoIrParaOContabil, ehLinhaIcms, naturezasDaConferencia, numerosDoHistorico, opcoesCfop, partesDoHistorico, linhasFaltando, semPendencias, soPendenciasQuePassam, totaisVerificacao, type LinhaRazao, type ResultadoVerificacao } from './verificarConta';

describe('numerosDoHistorico', () => {
  it('padrão fiscal: o número antes do CNPJ, ignorando o resto', () => {
    expect(numerosDoHistorico('conf NF-e ? - 29-54540585000161-NOME // NF 9009', false)).toEqual(['29']);
  });
  it('sem o padrão: números de 3+ dígitos (fiscal < 11 dígitos)', () => {
    expect(numerosDoHistorico('NF 12345 ref 9876543210123 e 777 12', false)).toEqual(['12345', '777']);
  });
  it('nota de 1 dígito com espaços em volta do traço (serviços tomados da 292)', () => {
    // o número no fim do nome ("NETO 006679") não é nota (Vitor, 08/10/2026)
    expect(numerosDoHistorico('Pelo valor de Serviços Tomados conf. NF nº - 6 - 27203457000150-RAIMUNDO PINHEIRO DOS SANTOS NETO 006679', true)).toEqual(['6']);
    expect(numerosDoHistorico('Pelo valor de Serviços Tomados conf. NF nº - 002600000000107 - 30295591000132-LEONEL RODRIGUES FREITAS', true)).toEqual(['002600000000107']);
  });
  it('o CNPJ com barra não vira nota: o "/0001-" não é a NF 1 (309, 08/10/2026)', () => {
    expect(numerosDoHistorico('Pelo valor de Serviços Tomados conf. NF nº - 002600000006032 - 08760011/0001-81-DIGITEC COPIADORA E IFORMATICA LTDA ME', true)).toEqual(['002600000006032']);
    expect(numerosDoHistorico('Pelo valor de Serviços Tomados conf. NF nº - 002600000003194 - 71400253/0001-09-ALEXSANDRO DE OLIVEIRA - CPF 96164395615', true)).toEqual(['002600000003194']);
    expect(numerosDoHistorico('conf NF 4521 - 08.760.011/0001-81 - DIGITEC', false)).toEqual(['4521']);
  });
  it('o código do histórico padrão ("00014" antes do texto) não é nota (289, 22/10/2026)', () => {
    const t = 'CLIENTE A LTDA 00014 Pelos Serviços Prestados conf. Nota Fiscal nº 000000000000186/000000000000186 -11222333000100 -CLIENTE A LTDA';
    expect(numerosDoHistorico(t, true)).toEqual(['000000000000186']);
    expect(numerosDoHistorico(t, false)).toEqual(['000000000000186']);
    expect(numerosDoHistorico('CLIENTE A LTDA 00014 Pelos Serviços Prestados conf. Nota Fiscal nº - 000000000000014-11222333000100-CLIENTE A LTDA', true).map(n => n.replace(/^0+/, ''))).toEqual(['14']);
  });
  it('serviço: aceita até 15 dígitos, mas não 11 (CPF) nem 14 (CNPJ)', () => {
    expect(numerosDoHistorico('NFS 202600000012345 CNPJ 11222333000100 CPF 12345678901 nr 777', true)).toEqual(['202600000012345', '777']);
  });
});

describe('partesDoHistorico', () => {
  it('nota, documento, nome, contrapartida e lançamento', () => {
    expect(partesDoHistorico('Fornecedores 21101 pelo valor conf NF-e 00029 - 54540585000161 - EMPRESA X')).toEqual({
      nota: '29', doc: '54540585000161', nome: 'EMPRESA X', contra: 'Fornecedores', lanc: '21101',
    });
  });
  it('CNPJ sem o zero da frente ou com pontuação (razão de serviços da 292)', () => {
    const base = 'Internet a Pagar 00067 Pelo serviços de acesso a internet conf nota fiscal de serviços nº - ';
    expect(partesDoHistorico(base + '000041699 - 7314935000191-CONECTA FIBRA LTDA')).toMatchObject({ nota: '41699', doc: '07314935000191', nome: 'CONECTA FIBRA LTDA' });
    expect(partesDoHistorico(base + '16787-07314935/0001-91-CONECTA FIBRA LTDA')).toMatchObject({ nota: '16787', doc: '07314935000191', nome: 'CONECTA FIBRA LTDA' });
    expect(partesDoHistorico(base + '000000000207372 - 52622141000140-CONECTA DIGITAL LTDA')).toMatchObject({ nota: '207372', doc: '52622141000140', nome: 'CONECTA DIGITAL LTDA' });
    expect(partesDoHistorico('NF 55 - 123.456.789-01 - MARIA')).toMatchObject({ nota: '55', doc: '12345678901', nome: 'MARIA' });
  });
  it('texto sem padrão devolve tudo vazio', () => {
    expect(partesDoHistorico('qualquer coisa')).toEqual({ nota: '', doc: '', nome: '', contra: '', lanc: '' });
  });
});

describe('ehLinhaIcms', () => {
  it('palavra ICMS inteira', () => {
    expect(ehLinhaIcms({ txt: 'ICMS a Recuperar s/ devolução' })).toBe(true);
    expect(ehLinhaIcms({ txt: 'Pelo valor do ICMS-ST' })).toBe(true);
    expect(ehLinhaIcms({ txt: 'DICMS 55' })).toBe(false);
  });
});

describe('conferirConta', () => {
  const COMPRA = 'Compra para comercialização';
  const e = empresa({
    contas: [conta('66005', 'Compras de Mercadorias'), conta('31122', 'Uso e Consumo')],
    entradas: [
      nota('1102', '6', 500, '100'),
      nota('1102', '6', 300, '101'),
      nota('1102', '6', 400, '200'),
      nota('1556', '215', 50, '200'), // mesma NF, outro CFOP
    ],
    naturezaConta: { [COMPRA]: ['66005'], 'Uso e Consumo': ['31122'] },
  });
  const conferir = (linhas: LinhaRazao[]) => conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 66005: linhas }, cfopGrupo: COMPRA, servTipo: null });

  it('só as notas do período (22/10/2026): a do mês seguinte não falta na conta', () => {
    const e9 = empresa({ ...e, entradas: [...e.entradas, nota('1102', '6', 230, '300', { data: '04/09/2026' })] });
    const r = (periodo?: { dataDe: string; dataAte: string; meses: string[] }) =>
      conferirConta({ empresa: e9, contas: [e9.contas[0]], razaoPorConta: { 66005: [linha('100', 500), linha('101', 300), linha('200', 400)] }, cfopGrupo: COMPRA, servTipo: null, periodo });
    expect(r().faltando.map(n => n.numero)).toEqual(['300']);
    const ate8 = r({ dataDe: '01/01/2026', dataAte: '31/08/2026', meses: [] });
    expect([ate8.faltando.length, ate8.somaFiscal]).toEqual([0, 1200]);
  });
  it('o razão até o mês seguinte (08/12/2026, a 49): o que sobra depois do período não é "A mais"; a nota do período lançada lá é achada', () => {
    const depois = (numero: string, valor: number): LinhaRazao => ({ ...linha(numero, valor), data: '06/08/2026' });
    const r = (linhas: LinhaRazao[]) => conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 66005: linhas }, cfopGrupo: COMPRA, servTipo: null, periodo: { dataDe: '01/01/2026', dataAte: '31/07/2026', meses: [] } });
    const a = r([linha('100', 500), linha('101', 300), depois('200', 400), depois('5998', 47880)]);
    expect([semPendencias(a), a.somaRazao, a.somaFiscal, a.linhas.length]).toEqual([true, 1200, 1200, 3]);
    const b = r([linha('100', 500), linha('101', 300), linha('200', 400), linha('5998', 47880)]);
    expect(b.aMais.map(l => l.valor)).toEqual([47880]);
  });
  it('tudo lançado: sem pendências', () => {
    const r = conferir([linha('100', 500), linha('101', 300), linha('200', 400)]);
    expect(semPendencias(r)).toBe(true);
    expect(r.somaFiscal).toBe(1200);
    expect(r.fonte).toBe('CFOP 1102 — ' + COMPRA);
  });
  it('sem o número no histórico, mas com o mesmo valor perto da data: conferida pelo valor (o pagamento no banco)', () => {
    const banco = (valor: number, data: string): LinhaRazao => ({ txt: 'DB.TR.C.DIF.TIT.INT comissao DOC.: 16283133', data, valor, sinal: 1, contra: '' });
    const r = conferir([linha('100', 500), banco(300, '06/07/2026'), linha('200', 400)]);
    expect(r.faltando).toEqual([]);
    expect(r.aMais).toEqual([]);
    expect(r.peloValor.map(p => p.nota.numero)).toEqual(['101']);
    expect(semPendencias(r)).toBe(true);
    // longe da data (mais de 5 dias): continua faltando e a linha fica a mais
    const r2 = conferir([linha('100', 500), banco(300, '20/07/2026'), linha('200', 400)]);
    expect(r2.faltando.map(n => n.numero)).toEqual(['101']);
    expect(r2.aMais.length).toBe(1);
  });
  it('nota que não está no razão: faltando', () => {
    const r = conferir([linha('100', 500), linha('200', 400)]);
    expect(r.faltando.map(n => n.numero)).toEqual(['101']);
  });
  it('o código do histórico com o número de outra nota não junta as linhas como duplicada (289, 22/10/2026)', () => {
    const comCodigo = (numero: string, valor: number): LinhaRazao => ({ txt: 'FORNECEDOR X LTDA 00100 Pelo valor conf. NF nº ' + numero + '/' + numero + ' -11222333000100 -FORNECEDOR X LTDA', data: '05/07/2026', valor, sinal: 1, contra: '' });
    const r = conferir([linha('100', 500), comCodigo('101', 300), comCodigo('200', 400)]);
    expect(r.duplicada).toEqual([]);
    expect(r.faltando).toEqual([]);
    expect(semPendencias(r)).toBe(true);
  });
  it('mesmo número duas vezes somando o valor da nota (itens): não é duplicada', () => {
    const r = conferir([linha('100', 200), linha('100', 300), linha('101', 300), linha('200', 400)]);
    expect(r.duplicada).toEqual([]);
    expect(semPendencias(r)).toBe(true);
  });
  it('mesmo número passando do valor: duplicada com o excesso e a linha que sobra', () => {
    const r = conferir([linha('100', 500), linha('100', 120), linha('101', 300), linha('200', 400)]);
    expect(r.duplicada.length).toBe(1);
    expect(r.duplicada[0]).toMatchObject({ numero: '100', vezes: 2 });
    expect(r.duplicada[0].valor).toBeCloseTo(120, 5);
    expect(r.duplicada[0].linhas.map(l => l.valor)).toEqual([120]);
  });
  it('o código do cliente no nome da contrapartida não é nota (237, "135 JOAO MOURA ROCHA", 07/12/2026)', () => {
    const t = '100 CLIENTE DA SILVA 00194 Pelas vendas de mercadorias a prazo conforme Nota Fiscal Eletronica nº 101-12345678901-100 CLIENTE DA SILVA';
    expect(numerosDoHistorico(t, false)).toEqual(['101']);
    const r = conferir([linha('100', 500), { txt: t, data: '05/07/2026', valor: 300, sinal: 1, contra: '' }, linha('200', 400)]);
    expect(r.duplicada).toEqual([]);
    expect(semPendencias(r)).toBe(true);
  });
  it('a mesma nota com dois CFOPs de mesmo valor, um de outra conta: não é duplicada, vai pra "a mais" com a dica (07/12/2026)', () => {
    const base = empresa();
    const n = (cfop: string, valor: number, numero: string, extra = {}) => nota(cfop, '6', valor, numero, extra);
    const dois = (outra: ReturnType<typeof nota>) => {
      const notas = [n('1102', 80, '900'), outra];
      const e = { ...base, entradas: notas, saidas: [] };
      const g = chaveNaturezaNota(notas[0], 'Entrada');
      return conferirConta({ empresa: e, contas: [conta('65001', 'Compras')], razaoPorConta: { 65001: [linha('900', 80), linha('900', 80)] }, cfopGrupo: g, servTipo: null });
    };
    const r = dois(n('1556', 80, '900'));
    expect(r.duplicada).toEqual([]);
    expect(r.aMais.map(l => [l.valor, /CFOP 1556/.test(l.dica || '')])).toEqual([[80, true]]);
    // a nota de mesmo número em outro dia é outra nota: aí é duplicada mesmo
    const d = dois(n('1556', 80, '900', { data: '20/07/2026' }));
    expect(d.duplicada.map(x => [x.numero, x.valor])).toEqual([['900', 80]]);
    expect(d.aMais).toEqual([]);
  });
  it('linha com o valor do item de outro CFOP da mesma NF: vai pra "a mais" com a dica', () => {
    const r = conferir([linha('100', 500), linha('101', 300), linha('200', 400), linha('200', 50)]);
    expect(r.duplicada).toEqual([]);
    expect(r.aMais.length).toBe(1);
    expect(r.aMais[0].valor).toBe(50);
    expect(r.aMais[0].dica).toBe('é do CFOP 1556 (conta 31122)');
  });
  it('linha de ICMS sai da conferência e vai pra lista própria', () => {
    const r = conferir([linha('100', 500), linha('101', 300), linha('200', 400), { ...linha('100', 90), txt: 'ICMS a Recuperar s/ NF 100' }]);
    expect(r.icms.length).toBe(1);
    expect(r.duplicada).toEqual([]);
    expect(r.somaSemIcms).toBe(1200);
    expect(r.somaRazao).toBe(1290);
  });
  it('totais: diferença = faltando − duplicadas − a mais − ICMS + sem explicação', () => {
    const r = conferir([linha('100', 500), linha('100', 120), linha('200', 400), { ...linha('0', 90), txt: 'ICMS s/ compra' }, linha('999', 7)]);
    const t = totaisVerificacao(r);
    expect(t.faltando).toBe(300);
    expect(t.duplicadas).toBeCloseTo(120, 5);
    expect(t.aMais).toBe(7);
    expect(t.icms).toBe(90);
    expect(t.diferenca).toBeCloseTo(1200 - 1117, 5);
    expect(t.faltando - t.duplicadas - t.aMais - t.icms + t.semExplicacao).toBeCloseTo(t.diferenca, 5);
    expect(t.semExplicacao).toBeCloseTo(0, 5);
  });
  it('sem CFOP escolhido: erro', () => {
    expect(() => conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: {}, cfopGrupo: null, servTipo: null })).toThrow('Escolha o CFOP');
  });
  it('nota de valor zero não entra em "faltando"', () => {
    const e0 = empresa({ ...e, entradas: [...e.entradas, nota('1102', '6', 0, '300')] });
    const r = conferirConta({ empresa: e0, contas: [e0.contas[0]], razaoPorConta: { 66005: [linha('100', 500), linha('101', 300), linha('200', 400)] }, cfopGrupo: COMPRA, servTipo: null });
    expect(r.faltando).toEqual([]);
    expect(semPendencias(r)).toBe(true);
  });
});

describe('conta ligada a várias naturezas (ex.: 96501 = 5102 + 5405)', () => {
  const V5102 = 'Venda de mercadoria adquirida ou recebida de terceiros';
  const V5405 = 'Venda de mercadoria, adquirida ou recebida de terceiros, na condição de contribuinte-substituído';
  const e = empresa({
    contas: [conta('96501', 'Vendas de Mercadorias', 0, 'Receita', 'C')],
    saidas: [
      nota('5102', '182', 100, '9001'),
      nota('5405', '182', 250, '9002'),
      nota('5102', '182', 68.09, '9756'),
      nota('5405', '182', 269.37, '9756'), // mesma NF, os dois CFOPs na mesma conta
    ],
    naturezaConta: { [V5102]: ['96501'], [V5405]: ['96501'] },
  });
  const conta96501 = e.contas[0];

  it('o campo CFOP mostra as duas naturezas juntas', () => {
    const op = opcoesCfop(e, conta96501);
    expect(op.vinculada).toBe(V5102);
    expect(op.rotulos[V5102]).toBe('5102, 5405 (4 notas)');
    expect(naturezasDaConferencia(e, ['96501'], V5102)).toEqual([V5102, V5405]);
  });
  it('confere contra todas: a venda 5405 não vira "a mais"', () => {
    const r = conferirConta({ empresa: e, contas: [conta96501], razaoPorConta: { 96501: [linha('9001', 100), linha('9002', 250), linha('9756', 337.46)] }, cfopGrupo: V5102, servTipo: null });
    expect(semPendencias(r)).toBe(true);
    expect(r.somaFiscal).toBeCloseTo(687.46, 5);
    expect(r.fonte).toBe('CFOP 5102, 5405');
  });
  it('NF com os dois CFOPs lançada duas vezes: duplicada pelo valor da nota inteira', () => {
    const r = conferirConta({ empresa: e, contas: [conta96501], razaoPorConta: { 96501: [linha('9001', 100), linha('9002', 250), linha('9756', 337.46), linha('9756', 337.46)] }, cfopGrupo: V5102, servTipo: null });
    expect(r.aMais).toEqual([]);
    expect(r.duplicada.length).toBe(1);
    expect(r.duplicada[0].valor).toBeCloseTo(337.46, 5);
  });
  it('CFOP escolhido à mão, que não é ligado à conta: só ele', () => {
    expect(naturezasDaConferencia(e, ['99999'], V5405)).toEqual([V5405]);
  });
});

describe('a nota que não vai para o Contábil (CFOP 1949/2949; Vitor, 22/10/2026)', () => {
  const OUTRA = 'Outra entrada de mercadoria ou prestação de serviço não especificada';
  const agua = nota('1949', '6', 120, '5001'), locacao = nota('1949', '6', 9000, '77');
  const e = empresa({ contas: [conta('87501', 'Água e Esgoto')], entradas: [agua, locacao], naturezaConta: { [OUTRA]: ['87501'] } });
  const conferir = (x: typeof e) => conferirConta({ empresa: x, contas: [x.contas[0]], razaoPorConta: { 87501: [linha('5001', 120)] }, cfopGrupo: OUTRA, servTipo: null });
  it('só os CFOPs 1949 e 2949 têm a opção', () => {
    expect(['1949', '2949', '1102', '5949'].map(podeNaoIrParaOContabil)).toEqual([true, true, false, false]);
  });
  it('marcada, sai da conferência e da soma das notas; a lista dela mostra para desfazer', () => {
    expect(conferir(e).faltando.map(n => n.numero)).toEqual(['77']);
    const marcada = marcarNotaNaoContabil(e, chaveNota(locacao), true, 'NF 77 · não vai para o Contábil', new Date());
    const r = conferir(marcada);
    expect([r.faltando.length, r.somaFiscal, semPendencias(r)]).toEqual([0, 120, true]);
    expect(linhasForaDoContabil(r).map(l => [l.nota, l.chave])).toEqual([['77', chaveNota(locacao)]]);
    expect(marcada.confHistorico[marcada.confHistorico.length - 1].texto).toBe('NF 77 · não vai para o Contábil');
    // desfazer: volta a faltar
    expect(conferir(marcarNotaNaoContabil(marcada, chaveNota(locacao), false, 'NF 77 · volta', new Date())).faltando.map(n => n.numero)).toEqual(['77']);
  });
});

describe('soPendenciasQuePassam (bens do ativo e ICMS: "Conferir mais adiante...")', () => {
  const base = { faltando: [], duplicada: [], aMais: [], peloValor: [], icms: [] } as unknown as ResultadoVerificacao;
  const falta = (cfop: string) => ({ cfop, numero: '1', nome: 'X', valor: 100, data: '15/01/2026' }) as unknown as ResultadoVerificacao['faltando'][number];
  it('só nota de bem faltando (o ICMS não conta): passa', () => {
    expect(soPendenciasQuePassam({ ...base, faltando: [falta('1551')] })).toBe(true);
    expect(soPendenciasQuePassam({ ...base, faltando: [falta('2551'), falta('1406')], icms: [{} as never] })).toBe(true);
  });
  it('sem pendência, nota que não é de bem ou algo a mais: não', () => {
    expect(soPendenciasQuePassam(base)).toBe(false);
    expect(soPendenciasQuePassam({ ...base, faltando: [falta('1551'), falta('1102')] })).toBe(false);
    expect(soPendenciasQuePassam({ ...base, faltando: [falta('1551')], aMais: [{} as never] })).toBe(false);
  });
});

describe('Operação incorreta (Vitor, 14/10/2026: serviço prestado na conta de tomados)', () => {
  const COMPRA = 'Compra para comercialização';
  const e = empresa({
    contas: [conta('66005', 'Compras de Mercadorias')],
    entradas: [nota('1102', '6', 500, '100')],
    servPrestados: [servico('646', 'PEREIRA CAMPOS ENGENHARIA LTDA', 7000, '160'), servico('777', 'OUTRO CLIENTE LTDA', 90, '160')],
    naturezaConta: { [COMPRA]: ['66005'] },
  });
  const conferir = (linhas: LinhaRazao[]) => conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 66005: linhas }, cfopGrupo: COMPRA, servTipo: null });
  const prestada: LinhaRazao = { txt: 'conf NF 646 - 11.222.333/0001-00 - PEREIRA CAMPOS ENGENHARIA LTDA', data: '04/08/2026', valor: 7000, sinal: 1, contra: '' };

  it('a nota de serviço prestado lançada na conta de entradas sai do "A mais" e vira "Operação incorreta"', () => {
    const r = conferir([linha('100', 500), prestada]);
    expect(r.aMais).toEqual([]);
    expect(r.operacaoIncorreta.map(l => l.txt)).toEqual([prestada.txt]);
    expect(r.operacoesDaConta).toEqual(['Entrada']);
    expect(semPendencias(r)).toBe(false);
    expect(soPendenciasQuePassam(r)).toBe(false);
    const t = totaisVerificacao(r);
    expect(t.operacaoIncorreta).toBe(7000);
    expect(t.semExplicacao).toBeCloseTo(0);
  });
  it('a coluna Operação: a linha da própria conta é Entrada; a nota faltando também', () => {
    const r = conferir([prestada]);
    expect(r.linhas.map(l => l.operacao)).toEqual(['Prestado']);
    expect(linhasFaltando(r).map(l => l.operacao)).toEqual(['Entrada']);
    expect(conferir([linha('100', 500)]).linhas[0].operacao).toBe('Entrada');
  });
  it('o "A mais" que é nota de outro CFOP da mesma operação mostra o CFOP dela (30/11/2026)', () => {
    const e2 = { ...e, entradas: [...e.entradas, nota('1556', '6', 300, '200')] };
    const r = conferirConta({ empresa: e2, contas: [e2.contas[0]], razaoPorConta: { 66005: [linha('100', 500), linha('200', 300)] }, cfopGrupo: COMPRA, servTipo: null });
    expect(r.aMais.map(l => [l.operacao, l.cfop])).toEqual([['Entrada', '1556']]);
    expect(linhaDaTabela(r.aMais[0]).cfop).toBe('1556');
  });
  it('o mesmo número de outro participante, com outro valor: não é a nota, continua "A mais"', () => {
    const r = conferir([linha('100', 500), { txt: 'conf NF 777 - 99.888.777/0001-66 - FULANO DE TAL', data: '05/07/2026', valor: 12, sinal: 1, contra: '' }]);
    expect(r.operacaoIncorreta).toEqual([]);
    expect(r.aMais.length).toBe(1);
  });
});

describe('honorário lançado sem nota (Vitor, 09/11/2026)', () => {
  const HONORARIO = 'serv|tomados|cat:honorario';
  const e = empresa({
    contas: [conta('31201', 'Honorários Contábeis'), conta('31130', 'Serviços de Terceiros')],
    servTomados: [servico('1234', 'NILMA DIAS OLIVEIRA - ME', 500, '42')],
    naturezaConta: { [HONORARIO]: ['31201'], 'serv|tomados|*': ['31130'] },
  });
  const conferir = (i: number, linhas: LinhaRazao[]) => conferirConta({ empresa: e, contas: [e.contas[i]], razaoPorConta: { [e.contas[i].codigo]: linhas }, cfopGrupo: null, servTipo: 'tomados' });
  const provisao: LinhaRazao = { txt: 'Honorários Contábeis a pagar 00121 Pelo valor de honorários contábeis a pagar 01/2026', data: '31/01/2026', valor: 500, sinal: -1, contra: '21000' };
  const comNota: LinhaRazao = { txt: 'Honorários Contábeis a pagar 00121 Pelo valor de honorários contábeis a pagar - 000000000001234 - 11222333000181-NILMA DIAS OLIVEIRA - ME', data: '18/03/2026', valor: 500, sinal: -1, contra: '21000' };

  it('a provisão do mês, sem número de nota, sai do "A mais" e não é pendência', () => {
    const r = conferir(0, [provisao, comNota]);
    expect(r.aMais).toEqual([]);
    expect(r.honorarioSemNota?.map(l => l.data)).toEqual(['31/01/2026']);
    expect(semPendencias(r)).toBe(true);
    const t = totaisVerificacao(r);
    expect(t.honorarioSemNota).toBe(500);
    expect(t.semExplicacao).toBeCloseTo(0);
  });
  it('a linha que cita um número de nota que não existe continua "A mais"', () => {
    const r = conferir(0, [comNota, { ...comNota, txt: comNota.txt.replace('1234', '9999') }]);
    expect(r.honorarioSemNota).toEqual([]);
    expect(r.aMais.length).toBe(1);
  });
  it('em outra conta de serviço, o lançamento sem nota continua "A mais"', () => {
    const r = conferir(1, [provisao]);
    expect(r.honorarioSemNota).toEqual([]);
    expect(r.aMais.length).toBe(1);
  });
});

describe('só as notas: o simples faturamento da entrega futura e as contas de adiantamento', () => {
  const nf = nota('6922', '194', 1000, '5890');
  const k = chaveNaturezaNota(nf, 'Saída');
  const e = empresa({ contas: [conta('21701', 'Adiantamento de Clientes', 0, 'Passivo', 'C')], saidas: [nf], naturezaConta: { [k]: ['21701'] } });
  // a conta de adiantamento: a nota e os recebimentos, Pix e baixas, que são de outro assunto
  const razao = [linha('5890', 1000), { ...linha('0', 300), txt: 'Recebimento de clientes CLIENTE Y' }, { ...linha('0', 120), txt: 'Pix - Recebido 05/07 CLIENTE Z' }];
  it('a nota na conta: sem pendência, os outros lançamentos não são "a mais"', () => {
    const r = conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 21701: razao }, cfopGrupo: k, servTipo: null });
    expect(r.soNotas).toEqual({ encontradas: 1, total: 1, outros: 2 });
    expect(r.aMais).toEqual([]);
    expect(semPendencias(r)).toBe(true);
  });
  it('a nota fora da conta: falta (a pendência continua)', () => {
    const r = conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 21701: razao.slice(1) }, cfopGrupo: k, servTipo: null });
    expect(r.soNotas).toMatchObject({ encontradas: 0, total: 1 });
    expect(r.faltando.map(n => n.numero)).toEqual(['5890']);
  });
  it('conferirSoAsNotas: o 5922/6922 ou a conta de adiantamento; os outros CFOPs e contas, não', () => {
    expect(conferirSoAsNotas(['6922'], [{ nome: 'Clientes' }])).toBe(true);
    expect(conferirSoAsNotas(['1102'], [{ nome: 'Adiantamentos a Fornecedores' }])).toBe(true);
    expect(conferirSoAsNotas(['1102'], [{ nome: 'Compras de Mercadorias' }])).toBe(false);
  });
  it('o Caixa (Vitor, 01/12/2026): só procura o cupom; a Caixa Econômica é banco', () => {
    expect(conferirSoAsNotas(['5929'], [{ nome: 'Caixa' }])).toBe(true);
    expect(conferirSoAsNotas(['5929'], [{ nome: 'Caixa Geral' }])).toBe(true);
    expect(conferirSoAsNotas(['1102'], [{ nome: 'Caixa Econômica Federal' }])).toBe(false);
    expect(conferirSoAsNotas(['1102'], [{ nome: 'Banco Caixa' }])).toBe(false);
  });
  it('o Caixa: a nota achada no meio de tudo, sem pendência; o Pix que cita o mesmo número não é duplicada', () => {
    const cupom = nota('5929', '30', 30, '14');
    const kc = chaveNaturezaNota(cupom, 'Saída');
    const ec = empresa({ contas: [conta('10101', 'Caixa', 0, 'Ativo', 'D')], saidas: [cupom], naturezaConta: { [kc]: ['10101'] } });
    const rz = [linha('14', 30), { ...linha('0', 12.9), txt: 'PIX RECEBIDO FULANO 014.445.835-73' }, { ...linha('0', 5000), txt: 'Vendas do dia' }];
    const r = conferirConta({ empresa: ec, contas: [ec.contas[0]], razaoPorConta: { 10101: rz }, cfopGrupo: kc, servTipo: null });
    expect(r.soNotas).toMatchObject({ encontradas: 1, total: 1 });
    expect(r.duplicada).toEqual([]);
    expect(semPendencias(r)).toBe(true);
  });
});

describe('a nota do fornecedor da categoria com o CFOP de outra natureza (Vitor, 10/11/2026)', () => {
  const base = {
    contas: [conta('31214', 'Internet')],
    servTomados: [servico('1', 'FORNECEDOR X LTDA', 10, '527')],
    servCat: { tomados: { 'fornecedor x ltda': { cat: 'internet', nome: 'FORNECEDOR X LTDA' } } },
    naturezaConta: { 'serv|tomados|cat:internet': ['31214'] },
  };
  const conferir = (entradas: ReturnType<typeof nota>[], linhas: LinhaRazao[]) => {
    const e = empresa({ ...base, entradas } as never);
    return conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 31214: linhas }, cfopGrupo: null, servTipo: 'tomados' });
  };
  it('a conta cita a nota pelo número e pelo valor: não é "A mais" e entra na soma das notas', () => {
    const r = conferir([nota('1556', '38', 63.79, '7749')], [linha('1', 10), linha('7749', 63.79)]);
    expect(r.aMais).toEqual([]);
    expect(r.somaFiscal).toBeCloseTo(73.79);
    expect(semPendencias(r)).toBe(true);
  });
  it('outro valor, ou a nota de outro fornecedor: continua sendo pendência', () => {
    expect(semPendencias(conferir([nota('1556', '38', 63.79, '7749')], [linha('1', 10), linha('7749', 50)]))).toBe(false);
    expect(conferir([nota('1556', '38', 63.79, '7749')], [linha('1', 10), linha('7749', 50)]).somaFiscal).toBeCloseTo(10);
    expect(conferir([nota('1556', '38', 63.79, '7749', { nome: 'OUTRO FORNECEDOR LTDA' })], [linha('1', 10), linha('7749', 63.79)]).somaFiscal).toBeCloseTo(10);
  });
  it('a nota que a conta não cita não entra (não vira "Faltando")', () => {
    const r = conferir([nota('1556', '38', 63.79, '7749')], [linha('1', 10)]);
    expect(r.faltando).toEqual([]);
    expect(r.somaFiscal).toBeCloseTo(10);
  });
});

describe('conta grande (03/12/2026: as Vendas da 237, 25 mil notas contra 23 mil linhas, travavam o navegador)', () => {
  it('casa pelo valor a linha mais perto na data, sem olhar todas as linhas para cada nota', () => {
    const VENDA = 'Venda de mercadoria adquirida ou recebida de terceiros';
    const entradas: never[] = [];
    const saidas = [];
    const linhas: LinhaRazao[] = [];
    // 20 mil notas sem o número no histórico: tudo vai pelo valor; muitos valores repetidos (o posto vende 50,00 e 100,00)
    for (let i = 0; i < 20000; i++) {
      const dia = String(1 + (i % 28)).padStart(2, '0'), mes = String(1 + (i % 10)).padStart(2, '0');
      const valor = [50, 100, 73.15, 12.4][i % 4] + (i % 97) / 100;
      saidas.push(nota('5102', '1', valor, String(500000 + i), { data: dia + '/' + mes + '/2026', nome: 'CONSUMIDOR FINAL' }));
      linhas.push({ txt: 'Pelas vendas de mercadorias a vista', data: dia + '/' + mes + '/2026', valor, sinal: 1, contra: '10101' });
    }
    const e = empresa({ contas: [conta('40101', 'Vendas de mercadorias', 0, 'Receita', 'C')], entradas, saidas, naturezaConta: { [VENDA]: ['40101'] } });
    const t = Date.now();
    const r = conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 40101: linhas }, cfopGrupo: VENDA, servTipo: null });
    expect(Date.now() - t).toBeLessThan(10000);
    expect(r.peloValor).toHaveLength(20000);
    expect(r.faltando).toHaveLength(0);
    expect(r.aMais).toHaveLength(0);
    // cada nota casou com uma linha do mesmo dia e do mesmo valor
    expect(r.peloValor.every(p => p.linha.data === p.nota.data && Math.abs(p.linha.valor - p.nota.valor) < 0.005)).toBe(true);
  }, 60000);

  it('com duas linhas de mesmo valor, a mais perto na data; empate fica com a que vem antes', () => {
    const VENDA = 'Venda de mercadoria adquirida ou recebida de terceiros';
    const e = empresa({ contas: [conta('40101', 'Vendas', 0, 'Receita', 'C')], saidas: [nota('5102', '1', 80, '9001', { data: '10/03/2026' })], naturezaConta: { [VENDA]: ['40101'] } });
    const l = (data: string, txt = 'venda a vista'): LinhaRazao => ({ txt, data, valor: 80, sinal: 1, contra: '' });
    const r = (ls: LinhaRazao[]) => conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 40101: ls }, cfopGrupo: VENDA, servTipo: null });
    expect(r([l('14/03/2026'), l('11/03/2026'), l('20/03/2026')]).peloValor[0].linha.data).toBe('11/03/2026');
    expect(r([l('12/03/2026', 'b'), l('08/03/2026', 'a')]).peloValor[0].linha.data).toBe('08/03/2026');
    expect(r([l('16/03/2026')]).peloValor).toHaveLength(0);
  });
});

describe('o consumidor final com 16 zeros no documento (04/12/2026)', () => {
  it('lê a nota de 1 e 2 dígitos', () => {
    expect(numerosDoHistorico('Pelas vendas de mercadorias a vista conforme NF-e  nº  56-0000000000000000-CONSUMIDOR FINAL', false)).toEqual(['56']);
    expect(numerosDoHistorico('Pelas vendas de mercadorias a vista conforme NF-e  nº  7-0000000000000000-CONSUMIDOR FINAL', false)).toEqual(['7']);
    expect(numerosDoHistorico('Pelas vendas de mercadorias a vista conforme NF-e  nº  196471-0000000000000000-CONSUMIDOR FINAL', false)).toEqual(['196471']);
    expect(partesDoHistorico('Pelas vendas de mercadorias a vista conforme NF-e  nº  56-0000000000000000-CONSUMIDOR FINAL').nota).toBe('56');
  });
});
