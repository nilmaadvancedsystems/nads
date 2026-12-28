import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, ArquivoLido, Lancamento } from '../tipos';
import { competencias, empresaNova, excluirArquivo, importar, jaTemNoPeriodo, lancamentosDe, linhasAuditoria, periodo, releituraPerderiaMes, releituraPioraOSaldo, rotuloPeriodo, soNovos } from './importacao';

const l = (dia: number, valor: number, historico = 'H'): Lancamento => ({ data: '2026-08-' + String(dia).padStart(2, '0'), valor, historico });
const lido = (nome: string, lancamentos: Lancamento[], erro: string | null = null): ArquivoLido => ({ nome, lancamentos, erro });
const agora = new Date('2026-09-29T12:00:00Z');
function ids() { let n = 0; return () => 'a' + ++n; }

describe('a releitura automática', () => {
  const noDia = (data: string): Lancamento => ({ data, valor: 100, historico: 'H' });
  const arquivo = (...datas: string[]) => ({ lancamentos: datas.map(noDia) }) as unknown as ArquivoImportado;
  const doisMeses = arquivo('2026-01-05', '2026-01-06', '2026-01-07', '2026-02-05', '2026-02-06', '2026-02-07');

  it('não troca quando a leitura nova perderia um mês', () => {
    expect(releituraPerderiaMes(doisMeses, lido('a.pdf', [noDia('2026-02-05')]))).toBe(true);
  });
  it('troca quando a leitura nova cobre os meses', () => {
    expect(releituraPerderiaMes(doisMeses, lido('a.pdf', [noDia('2026-01-05'), noDia('2026-02-05')]))).toBe(false);
  });
  it('o arquivo que estava vazio recebe o que o leitor novo achar', () => {
    expect(releituraPerderiaMes(arquivo(), lido('a.pdf', [noDia('2026-02-05')]))).toBe(false);
  });
  it('não troca a leitura que fechava com o saldo do banco por uma que não fecha', () => {
    const fecha = { conferidos: 3, naoFecham: 0, exemplos: [] };
    const naoFecha = { conferidos: 3, naoFecham: 1, exemplos: [{ data: '2026-01-05', impresso: 100, calculado: 90 }] };
    const comConferencia = { ...doisMeses, conferenciaPeloSaldo: fecha } as ArquivoImportado;
    expect(releituraPioraOSaldo(comConferencia, { ...lido('a.pdf', [noDia('2026-01-05')]), conferenciaPeloSaldo: naoFecha })).toBe(true);
    expect(releituraPioraOSaldo(comConferencia, { ...lido('a.pdf', [noDia('2026-01-05')]), conferenciaPeloSaldo: fecha })).toBe(false);
    // o arquivo de antes da conferência (sem ela) pode receber a leitura nova
    expect(releituraPioraOSaldo(doisMeses, { ...lido('a.pdf', [noDia('2026-01-05')]), conferenciaPeloSaldo: naoFecha })).toBe(false);
  });
  it('o guardado sem a conferência, que dá o saldo impresso onde a leitura nova não fecha, fica', () => {
    const guardado = (saldoAnterior?: number) => ({ lancamentos: [{ data: '2026-02-08', valor: -30, historico: 'PIX' }, { data: '2026-02-11', valor: -10, historico: 'COMPRA' }], saldoAnterior }) as unknown as ArquivoImportado;
    const novo = { ...lido('a.pdf', [{ data: '2026-02-11', valor: -10, historico: 'COMPRA' }]), conferenciaPeloSaldo: { conferidos: 1, naoFecham: 1, exemplos: [{ data: '2026-02-11', impresso: 60, calculado: 90 }] } };
    expect(releituraPioraOSaldo(guardado(100), novo)).toBe(true);
    expect(releituraPioraOSaldo(guardado(101), novo)).toBe(false);
    expect(releituraPioraOSaldo(guardado(), novo)).toBe(false);
  });
  it('não troca o consolidado do Bradesco pelo simples; o contrário pode', () => {
    const guardado = (modeloDoBradesco: 'consolidado' | 'simples') => ({ ...doisMeses, modeloDoBradesco }) as ArquivoImportado;
    const novo = (modeloDoBradesco: 'consolidado' | 'simples') => ({ ...lido('a.pdf', [noDia('2026-01-05')]), modeloDoBradesco });
    expect(releituraPioraOSaldo(guardado('consolidado'), novo('simples'))).toBe(true);
    expect(releituraPioraOSaldo(guardado('simples'), novo('consolidado'))).toBe(false);
    expect(releituraPioraOSaldo(guardado('consolidado'), novo('consolidado'))).toBe(false);
  });
  it('a leitura com erro e a fatura do cartão seguem para o relerExtrato decidir', () => {
    expect(releituraPerderiaMes(doisMeses, lido('a.pdf', [], 'sem texto'))).toBe(false);
    expect(releituraPerderiaMes(doisMeses, { ...lido('a.pdf', [], 'É a fatura'), faturaDeCartao: true })).toBe(false);
  });
});

describe('importação', () => {
  it('primeira vez grava tudo; arquivo com erro ou vazio fica de fora', () => {
    const r = importar(empresaNova('X'), 'banco', [lido('a.pdf', [l(1, 10), l(2, -5)]), lido('b.pdf', [], 'sem texto'), lido('c.pdf', [])], 'primeira', agora, ids());
    expect(r.gravados).toBe(2);
    expect(r.arquivos).toBe(1);
    expect(r.empresa.arquivos[0]).toMatchObject({ id: 'a1', nome: 'a.pdf', lado: 'banco', modo: 'primeira', importadoEm: agora.toISOString() });
    expect(lancamentosDe(r.empresa, 'banco').map(x => x.id)).toEqual(['a1:0', 'a1:1']);
    expect(lancamentosDe(r.empresa, 'sistema')).toEqual([]);
    expect(r.empresa.auditoria[0].acao).toBe('Importou extrato');
  });

  it('apenas novas: reimportar o mesmo arquivo não grava nada; repetido conta', () => {
    const e = importar(empresaNova('X'), 'banco', [lido('a.pdf', [l(1, 10), l(1, 10), l(2, -5)])], 'primeira', agora, ids()).empresa;
    expect(jaTemNoPeriodo(e, 'banco', [lido('a.pdf', [l(1, 10)])])).toBeGreaterThan(0);
    expect(jaTemNoPeriodo(e, 'sistema', [lido('a.pdf', [l(1, 10)])])).toBe(0);
    const r = importar(e, 'banco', [lido('a.pdf', [l(1, 10), l(1, 10), l(1, 10), l(2, -5), l(3, 7)])], 'novas', agora, ids());
    expect([r.gravados, r.jaExistiam]).toEqual([2, 3]);
    expect(lancamentosDe(r.empresa, 'banco').length).toBe(5);
    const de = importar(r.empresa, 'banco', [lido('a.pdf', [l(1, 10)])], 'novas', agora, ids());
    expect([de.gravados, de.arquivos, de.empresa.arquivos.length]).toEqual([0, 0, 2]);
  });

  it('sobrepor apaga só as datas do arquivo novo', () => {
    const e = importar(empresaNova('X'), 'banco', [lido('jul-ago.pdf', [l(1, 10), l(15, 20), l(30, 30)])], 'primeira', agora, ids()).empresa;
    const r = importar(e, 'banco', [lido('novo.pdf', [l(10, 1), l(20, 2)])], 'sobrepor', agora, ids());
    expect(r.substituidos).toBe(1);
    expect(lancamentosDe(r.empresa, 'banco').map(x => x.valor).sort((a, b) => a - b)).toEqual([1, 2, 10, 30]);
  });

  it('sobrepor que esvazia um arquivo tira o arquivo', () => {
    const e = importar(empresaNova('X'), 'banco', [lido('a.pdf', [l(5, 10)])], 'primeira', agora, ids()).empresa;
    const r = importar(e, 'banco', [lido('b.pdf', [l(1, 1), l(9, 2)])], 'sobrepor', agora, ids());
    expect(r.empresa.arquivos.map(a => a.nome)).toEqual(['b.pdf']);
  });

  it('excluir arquivo registra na auditoria', () => {
    const e = importar(empresaNova('X'), 'sistema', [lido('razao.xlsx', [l(5, 10)])], 'primeira', new Date('2026-09-01T00:00:00Z'), ids()).empresa;
    const x = excluirArquivo(e, 'a1', agora);
    expect(x.arquivos).toEqual([]);
    expect(linhasAuditoria(x).map(a => [a.acao, a.detalhe])).toEqual([
      ['Excluiu arquivo', 'Sistema: razao.xlsx · 1 lançamento(s)'],
      ['Importou lançamentos do sistema', 'razao.xlsx · 1 gravado(s)'],
    ]);
    expect(excluirArquivo(e, 'nao-existe', agora)).toBe(e);
  });

  it('período e competências', () => {
    expect(rotuloPeriodo(periodo([l(9, 1), l(2, 1), l(30, 1)]))).toBe('02/08/2026 a 30/08/2026');
    expect(rotuloPeriodo(periodo([]))).toBe('—');
    const e = importar(empresaNova('X'), 'banco', [lido('a', [l(1, 1), { data: '2026-07-31', valor: 1, historico: '' }])], 'primeira', agora, ids()).empresa;
    expect(competencias(e)).toEqual(['2026-07', '2026-08']);
  });

  it('soNovos conta repetições', () => {
    expect(soNovos([l(1, 1, 'Á')], [l(1, 1, 'a'), l(1, 1, 'a')])).toEqual([l(1, 1, 'a')]);
  });

  it('soNovos sem histórico: o igual de verdade casa primeiro, e o que entra é o que não está guardado (09/12/2026, a 49)', () => {
    // guardados: o Pix da Maria e um de mesmo valor com o nome em outro lançamento (a quebra de página); o arquivo traz os
    // dois da Maria e do Jonas e mais um: entra o Jonas, nunca a Maria de novo
    const velhos = [l(31, 3000, '15:11 Pix Maria'), l(31, 3000, '08:28 Pix')];
    const novos = [l(31, 3000, '08:28 Pix Julio'), l(31, 3000, '15:11 Pix Maria'), l(31, 3000, '16:06 Pix Jonas')];
    expect(soNovos(velhos, novos, true)).toEqual([l(31, 3000, '16:06 Pix Jonas')]);
    // importar o mesmo de novo: nada
    expect(soNovos([...velhos, l(31, 3000, '16:06 Pix Jonas')], novos, true)).toEqual([]);
  });
});
