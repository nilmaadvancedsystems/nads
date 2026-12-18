// O resumo do fechamento do mês (18/12/2026): o resumo de cada banco e o que falta na empresa. Só dados inventados.
import { describe, expect, it } from 'vitest';
import {
  fechamentoDaEmpresa, mesVazio, resumoDoBancoNoMes, resumosIguais, textoDasFaltas,
  type ComprovanteDoLancatudo, type LinhaDoRegistro, type MesDoLancatudo, type ResumoDoFechamento,
} from './index';

const MES = '2031-05';
const linha = (chave: string, situacao: LinhaDoRegistro['situacao'], extra: Partial<LinhaDoRegistro> = {}): LinhaDoRegistro => ({
  chave, data: MES + '-10', valor: -1000, historicoDoBanco: 'PIX ' + chave, historico: 'Pix', codHistorico: '', documento: '',
  contaDoBanco: '10501', conta: situacao === 'pendente' ? null : '30101', nomeDaConta: '', origem: null, situacao, ...extra,
});
const comp = (id: string, extra: Partial<ComprovanteDoLancatudo> = {}): ComprovanteDoLancatudo => ({
  id, nome: id + '.pdf', data: MES + '-10', valor: 1000, favorecido: 'FORNECEDOR INVENTADO ' + id, documento: '', tipo: 'pix', em: MES + '-11T00:00:00.000Z', por: 'Ana', ...extra,
});
const totaisDe = (ls: readonly LinhaDoRegistro[]) => ({
  linhas: ls.length, conciliadas: ls.filter(l => l.situacao === 'conciliada').length, sugeridas: ls.filter(l => l.situacao === 'sugerida').length,
  pendentes: ls.filter(l => l.situacao === 'pendente').length, ignoradas: ls.filter(l => l.situacao === 'ignorada').length, noRazao: ls.filter(l => l.situacao === 'no-razao').length,
});
const resumo = (ls: readonly LinhaDoRegistro[], o: { comprovantes?: ComprovanteDoLancatudo[]; mes?: MesDoLancatudo; ponta?: boolean; fora?: boolean; contaDoBanco?: string; problema?: string | null } = {}) =>
  resumoDoBancoNoMes({
    linhas: ls, totais: totaisDe(ls), comprovantes: o.comprovantes || [], faixa: ls.length ? { de: MES + '-01', ate: MES + '-31', fora: o.fora ? { quantos: 1, de: MES + '-01', ate: MES + '-01' } : null } : null,
    ponta: !!o.ponta, contaDoBanco: o.contaDoBanco ?? '10501', problemaDoBanco: o.problema ?? null, mes: o.mes || mesVazio(MES), banco: 'b1', nome: 'Banco Um', em: '2031-06-01T10:00:00.000Z',
  });
/** um resumo completo (dos novos), tudo certo e já exportado */
const pronto = (r: Partial<ResumoDoFechamento> = {}): ResumoDoFechamento => ({
  linhas: 10, pendentes: 0, prontas: 10, em: 'x', exportadoEm: '2031-06-02T10:00:00.000Z', exportadoPor: 'Ana', nome: 'Banco Um',
  semExtrato: false, ponta: false, parcial: false, semLinha: 0, semCodigo: false, aExportar: 0, ...r,
});
const base = { bancosDoCadastro: null, cnpj: '11222333000181', noSci: false, competencia: MES };
const exportado = (chaves?: string[], destino: MesDoLancatudo['exportacoes'][number]['destino'] = 'arquivo'): MesDoLancatudo =>
  ({ ...mesVazio(MES), exportacoes: [{ em: '2031-06-02T10:00:00.000Z', por: 'Ana', banco: 'b1', quantidade: 1, destino, ...(chaves ? { chaves } : {}) }] });

describe('resumoDoBancoNoMes', () => {
  it('sem extrato no mês', () => {
    expect(resumo([])).toMatchObject({ linhas: 0, semExtrato: true, parcial: false, semLinha: 0, aExportar: 0 });
  });
  it('a ponta e o extrato parcial', () => {
    expect(resumo([linha('a', 'conciliada')], { ponta: true }).ponta).toBe(true);
    expect(resumo([linha('a', 'conciliada')], { fora: true }).parcial).toBe(true);
  });
  it('as sugeridas entram nas pendentes', () => {
    expect(resumo([linha('a', 'sugerida'), linha('b', 'pendente'), linha('c', 'no-razao')])).toMatchObject({ pendentes: 2, prontas: 1 });
  });
  it('sem código ou com código recusado pelo plano', () => {
    expect(resumo([linha('a', 'conciliada')], { contaDoBanco: '' }).semCodigo).toBe(true);
    expect(resumo([linha('a', 'conciliada')], { problema: 'sintética' }).semCodigo).toBe(true);
    expect(resumo([linha('a', 'conciliada')]).semCodigo).toBe(false);
  });
  it('o comprovante casado, o do lote e o repetido não contam como sem linha', () => {
    const ls = [
      linha('a', 'conciliada', { comprovante: { id: 'c1', nome: 'c1.pdf', favorecido: '', documento: '', tipo: 'pix' } }),
      linha('b', 'conciliada', { lote: [{ id: 'c2', nome: 'c2.pdf', favorecido: '', documento: '', tipo: 'pix', valor: 500 }] }),
    ];
    const lista = [comp('c1'), comp('c2'), comp('c3', { valor: 777, data: MES + '-20' }), comp('c4', { favorecido: 'FORNECEDOR INVENTADO c1' })];
    // c4 é o mesmo pagamento do c1 (mesmo valor, dia e favorecido): repetido, não sem linha
    expect(resumo(ls, { comprovantes: lista }).semLinha).toBe(1);
  });
  it('a exportar: as conciliadas que ainda não foram', () => {
    const ls = [linha('a', 'conciliada'), linha('b', 'conciliada'), linha('c', 'pendente')];
    expect(resumo(ls).aExportar).toBe(2);
    expect(resumo(ls, { mes: exportado(['a']) }).aExportar).toBe(1);
  });
  it('exportação antiga sem as chaves conta como tudo exportado; a Simples Conferência não conta', () => {
    const ls = [linha('a', 'conciliada')];
    expect(resumo(ls, { mes: exportado() })).toMatchObject({ aExportar: 0, exportadoEm: '2031-06-02T10:00:00.000Z' });
    expect(resumo(ls, { mes: exportado(['a'], 'conferencia') })).toMatchObject({ aExportar: 1, exportadoEm: '' });
  });
  it('o envio ao SCI não conta como exportado ao Alterdata, com ou sem as chaves', () => {
    const ls = [linha('a', 'conciliada')];
    expect(resumo(ls, { mes: exportado(undefined, 'sci') })).toMatchObject({ aExportar: 1, exportadoEm: '' });
    expect(resumo(ls, { mes: exportado(['a'], 'lancamentos') })).toMatchObject({ aExportar: 1, exportadoEm: '' });
  });
  it('resumosIguais ignora a hora da gravação', () => {
    const a = resumo([linha('a', 'conciliada')]);
    expect(resumosIguais(a, { ...a, em: 'outra' })).toBe(true);
    expect(resumosIguais(a, { ...a, pendentes: 1 })).toBe(false);
    expect(resumosIguais(a, undefined)).toBe(false);
  });
});

describe('fechamentoDaEmpresa', () => {
  it('sem resumo e sem banco no Cadastro: não aberta, falta a conta do banco', () => {
    const f = fechamentoDaEmpresa({ ...base, guardados: undefined });
    expect(f.situacao).toBe('nao-aberta');
    expect(f.faltas.map(x => x.secao)).toEqual(['contas']);
  });
  it('Cadastro com bancos, mas nenhum no mês: não vira o banco genérico', () => {
    const f = fechamentoDaEmpresa({ ...base, guardados: undefined, bancosDoCadastro: [{ id: 'b1', nome: 'Banco Um', contaContabil: '10501', ate: '2030-12' }] });
    expect(f.faltas.map(x => x.texto)).toEqual(['conta do banco no Cadastro']);
  });
  it('sem resumo e sem código no Cadastro: falta o código', () => {
    const f = fechamentoDaEmpresa({ ...base, guardados: undefined, bancosDoCadastro: [{ id: 'b1', nome: 'Banco Um' }] });
    expect(f.faltas).toEqual([{ texto: 'código do Banco Um', secao: 'registro', banco: 'b1' }]);
  });
  it('empresa sem a lista de bancos no Cadastro, com resumo: não acusa a conta do banco', () => {
    const f = fechamentoDaEmpresa({ ...base, guardados: { b1: pronto() } });
    expect(f.faltas).toEqual([]);
    expect(f.situacao).toBe('exportada');
  });
  it('sem extrato, a ponta e o extrato parcial', () => {
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ semExtrato: true, linhas: 0, prontas: 0 }) } }).faltas[0]).toEqual({ texto: 'extrato do Banco Um', secao: 'extrato', banco: 'b1' });
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ ponta: true }) } }).faltas[0].texto).toBe('extrato do Banco Um');
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ parcial: true }) } }).faltas[0].texto).toBe('extrato inteiro do Banco Um');
  });
  it('dois bancos somados: sem conta e comprovantes no banco que tem mais', () => {
    const f = fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ pendentes: 2, semLinha: 1 }), b2: pronto({ nome: 'Banco Dois', pendentes: 5, linhas: 20, prontas: 15 }) } });
    expect(f.situacao).toBe('falta');
    expect(f.faltas).toEqual([
      { texto: '7 sem conta', secao: 'registro', banco: 'b2' },
      { texto: '1 comprovante sem linha', secao: 'comprovantes', banco: 'b1' },
    ]);
    expect(f.pct).toBe(83);
    expect(f.linhas).toBe(30);
  });
  it('documento antigo sem os campos novos não inventa falta e não fica exportada', () => {
    const antigo: ResumoDoFechamento = { linhas: 10, pendentes: 0, prontas: 10, em: 'x', exportadoEm: '2031-06-02T10:00:00.000Z', exportadoPor: 'Ana' };
    const f = fechamentoDaEmpresa({ ...base, guardados: { b1: antigo } });
    expect(f.faltas).toEqual([]);
    expect(f.situacao).toBe('abrir');
    expect(f.desconhecidos.length).toBe(1);
  });
  it('banco do Cadastro sem resumo é desconhecido, não falta', () => {
    const f = fechamentoDaEmpresa({ ...base, guardados: { b1: pronto() }, bancosDoCadastro: [{ id: 'b1', nome: 'Banco Um', contaContabil: '10501' }, { id: 'b2', nome: 'Banco Dois' }] });
    expect(f.faltas).toEqual([]);
    expect(f.desconhecidos).toEqual(['Banco Dois não aberto no mês']);
    expect(f.situacao).toBe('abrir');
    // com linhas a exportar no banco aberto, é "exportar"
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ aExportar: 2 }) }, bancosDoCadastro: [{ id: 'b1', nome: 'Banco Um', contaContabil: '10501' }, { id: 'b2', nome: 'Banco Dois' }] }).situacao).toBe('exportar');
  });
  it('tudo certo mas com linhas a exportar', () => {
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ aExportar: 3 }) } }).situacao).toBe('exportar');
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ aExportar: 0, exportadoEm: '' }) } }).situacao).toBe('exportada');
  });
  it('no SCI, com ou sem resumo gravado antes (decisão do dono)', () => {
    expect(fechamentoDaEmpresa({ ...base, guardados: undefined, noSci: true }).situacao).toBe('no-sci');
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto() }, noSci: true }).situacao).toBe('no-sci');
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ pendentes: 3 }) }, noSci: true }).situacao).toBe('no-sci');
  });
  it('sem CNPJ vai para as Regras; CNPJ desconhecido (sem Cadastro) não é falta', () => {
    expect(fechamentoDaEmpresa({ ...base, cnpj: '', guardados: { b1: pronto() } }).faltas).toEqual([{ texto: 'CNPJ no Cadastro', secao: 'regras' }]);
    expect(fechamentoDaEmpresa({ ...base, cnpj: null, guardados: { b1: pronto() } }).faltas).toEqual([]);
  });
  it('o código do banco que falta', () => {
    expect(fechamentoDaEmpresa({ ...base, guardados: { b1: pronto({ semCodigo: true }) } }).faltas[0]).toEqual({ texto: 'código do Banco Um', secao: 'registro', banco: 'b1' });
  });
});

describe('textoDasFaltas', () => {
  it('as duas primeiras e o +N', () => {
    expect(textoDasFaltas([])).toBe('');
    expect(textoDasFaltas([{ texto: 'a' }, { texto: 'b' }])).toBe('a · b');
    expect(textoDasFaltas([{ texto: 'a' }, { texto: 'b' }, { texto: 'c' }, { texto: 'd' }])).toBe('a · b +2');
  });
});
