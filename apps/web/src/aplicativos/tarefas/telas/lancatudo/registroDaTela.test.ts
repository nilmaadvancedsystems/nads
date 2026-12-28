import { describe, expect, it } from 'vitest';
import {
  divisaoDaSelecao, linhaCasaComABusca, numerosDoResumo, perguntaParaExcluirRegra, perguntaParaTirarComprovante, rotuloDoConfirmarSugeridas,
  sugeridasDaSelecao, textoDaUltimaExportacao, textoDoIgnorar, valorCasaComABusca,
} from './registroDaTela';

// 18/12/2026: dados inventados
const comp = (favorecido: string, documento: string) => ({ id: favorecido, nome: favorecido + '.pdf', favorecido, documento, tipo: 'pix' as const, valor: 850000, data: '2026-01-05' });
const linha = (o: Partial<Parameters<typeof linhaCasaComABusca>[0]> = {}) => ({
  historicoDoBanco: 'PIX ENVIADO', historico: 'Pagamento', conta: '501', nomeDaConta: 'Fornecedores', valor: -850000, ...o,
});

describe('a busca do Registro (TELA-4)', () => {
  it('acha o CNPJ e o favorecido do comprovante e do lote', () => {
    const l = linha({ comprovante: comp('Padaria Inventada Ltda', '11222333000181') as never });
    expect(linhaCasaComABusca(l, '11222333000181')).toBe(true);
    expect(linhaCasaComABusca(l, '11.222.333/0001-81')).toBe(true);
    expect(linhaCasaComABusca(l, 'padaria')).toBe(true);
    const doLote = linha({ lote: [comp('Fulano de Teste', '12345678909') as never] });
    expect(linhaCasaComABusca(doLote, 'fulano')).toBe(true);
    expect(linhaCasaComABusca(doLote, '123.456.789-09')).toBe(true);
  });
  it('acha o valor sem pontuação e o formatado, e não acha o que não tem', () => {
    const l = linha();
    expect(linhaCasaComABusca(l, '8500')).toBe(true);
    expect(linhaCasaComABusca(l, '8.500,00')).toBe(true);
    expect(linhaCasaComABusca(l, 'R$ 8500')).toBe(true);
    expect(linhaCasaComABusca(l, '9100')).toBe(false);
    expect(linhaCasaComABusca(l, 'tarifa')).toBe(false);
    expect(linhaCasaComABusca(l, '')).toBe(true);
  });

  it('o valor casa inteiro, não um pedaço; a data não compara com o valor nem com o CNPJ (18/12/2026)', () => {
    expect(valorCasaComABusca(-850000, '8500')).toBe(true);
    expect(valorCasaComABusca(8500, '8500')).toBe(true);
    expect(valorCasaComABusca(85000, '8500')).toBe(false);
    expect(valorCasaComABusca(-850050, '8500')).toBe(true);
    expect(valorCasaComABusca(-850050, '8.500,50')).toBe(true);
    expect(valorCasaComABusca(10400, '01/04')).toBe(false);
    expect(valorCasaComABusca(10400, 'pix 104')).toBe(false);
    expect(linhaCasaComABusca(linha({ comprovante: comp('Fulano', '11222333010481') }), '01/04')).toBe(false);
    expect(linhaCasaComABusca(linha({ comprovante: comp('Fulano', '11222333010481') }), '0104')).toBe(true);
  });
});

describe('o resumo do painel (TELA-5)', () => {
  it('as sugeridas entram nas que faltam', () => {
    expect(numerosDoResumo({ pendentes: 0, sugeridas: 3, conciliadas: 120, ignoradas: 0, noRazao: 0 })).toEqual({ pendentes: 3, prontas: 120 });
  });
});

describe('a última exportação (TELA-8)', () => {
  const x = (em: string, destino: 'arquivo' | 'alterdata' | 'conferencia', quantidade = 4) => ({ em, por: 'Ana', banco: 'b1', quantidade, destino });
  it('a Simples Conferência não esconde a última saída', () => {
    const t = textoDaUltimaExportacao([x('2026-03-10T15:00:00Z', 'conferencia', 40), x('2026-03-09T12:00:00Z', 'alterdata')]);
    expect(t).toMatch(/^Exportado em .* por Ana · 4 lançamentos \(importado no Alterdata\) · Conferência baixada em .* por Ana$/);
    expect(t).not.toContain('Simples Conferência');
  });
  it('a conferência mais velha que a saída não aparece; só a conferência fica sozinha', () => {
    expect(textoDaUltimaExportacao([x('2026-03-08T12:00:00Z', 'conferencia'), x('2026-03-09T12:00:00Z', 'arquivo', 1)])).toMatch(/^Exportado em .* · 1 lançamento$/);
    expect(textoDaUltimaExportacao([x('2026-03-08T12:00:00Z', 'conferencia')])).toMatch(/^Conferência baixada em /);
    expect(textoDaUltimaExportacao([])).toBe('');
  });
});

describe('as sugeridas da seleção (TELA-3)', () => {
  const ls = [{ chave: 'a', situacao: 'sugerida' as const }, { chave: 'b', situacao: 'sugerida' as const }, { chave: 'c', situacao: 'pendente' as const }];
  it('sem marcadas, todas; com marcadas, só as sugeridas entre elas', () => {
    expect(sugeridasDaSelecao(ls, new Set()).map(l => l.chave)).toEqual(['a', 'b']);
    expect(sugeridasDaSelecao(ls, new Set(['a', 'c'])).map(l => l.chave)).toEqual(['a']);
    expect(sugeridasDaSelecao(ls, new Set(['c']))).toEqual([]);
  });
  it('o rótulo diz qual dos dois', () => {
    expect(rotuloDoConfirmarSugeridas(40, 0, 0)).toBe('Confirmar as 40 sugeridas pelo razão');
    expect(rotuloDoConfirmarSugeridas(40, 5, 2)).toBe('Confirmar as 2 sugeridas marcadas');
    expect(rotuloDoConfirmarSugeridas(40, 5, 1)).toBe('Confirmar a sugerida marcada');
  });
});

describe('tirar e voltar em lote (TELA-6)', () => {
  it('tira só as que vão e volta só as tiradas; a do razão fica de fora', () => {
    const ls = [{ chave: 'a', situacao: 'conciliada' as const }, { chave: 'b', situacao: 'ignorada' as const }, { chave: 'c', situacao: 'no-razao' as const }, { chave: 'd', situacao: 'pendente' as const }];
    expect(divisaoDaSelecao(ls, ['a', 'b', 'c'])).toEqual({ tirar: ['a'], voltar: ['b'] });
    expect(divisaoDaSelecao(ls, ['c'])).toEqual({ tirar: [], voltar: [] });
    // a "No razão" que a barra antiga tirou volta (18/12/2026)
    expect(divisaoDaSelecao([{ chave: 'e', situacao: 'no-razao' as const, tiradaNoRazao: true as const }], ['e'])).toEqual({ tirar: [], voltar: ['e'] });
    expect(textoDoIgnorar(3, true)).toBe('3 linhas tiradas da exportação');
    expect(textoDoIgnorar(1, false)).toBe('1 linha voltou para a exportação');
  });
});

describe('as perguntas antes de apagar (TELA-7)', () => {
  it('dizem o efeito', () => {
    expect(perguntaParaExcluirRegra({ expressao: 'TARIFA', conta: '601' }, 3)).toBe('A regra "TARIFA" → 601 sai desta conta bancária em todos os meses. 3 linhas deste mês voltam a ficar sem conta.');
    expect(perguntaParaExcluirRegra({ expressao: 'TARIFA', conta: '601' }, 0)).not.toContain('linha');
    expect(perguntaParaTirarComprovante('a.pdf', true)).toContain('perde o favorecido');
    expect(perguntaParaTirarComprovante('a.pdf', false)).not.toContain('perde');
  });
});

describe('busca pelo CNPJ com letras', () => {
  const l = linha({ comprovante: comp('FORNECEDOR', '12ABC34501DE35') });
  it('com e sem pontuação', () => {
    expect(linhaCasaComABusca(l, '12ABC34501DE35')).toBe(true);
    expect(linhaCasaComABusca(l, '12.abc.345')).toBe(true);
    expect(linhaCasaComABusca(l, '12abc345 01')).toBe(true);
    expect(linhaCasaComABusca(l, '12ABD345')).toBe(false);
  });
});
