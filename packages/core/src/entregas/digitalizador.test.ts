// O digitalizador rápido do app do Entregas (23/12/2026): a leitura da folha, os grupos, o nome do PDF, o destino e a parada.
import { describe, expect, it } from 'vitest';
import { clienteDaRotaDoDocumento } from './documentos';
import { destinoDoGrupo, entregaDoGrupo, folhaDaLeitura, gruposDasFolhas, lerFolha, nomeDoPdfDigitalizado, resumoDoGrupo, valorDaFolha, type FolhaDigitalizada } from './digitalizador';

const A = clienteDaRotaDoDocumento('a', { nome: 'PADARIA EXEMPLO LTDA', codigoOrigem: '10', documento: '11.222.333/0001-81', ativo: true, zona: 'central' });
const B = clienteDaRotaDoDocumento('b', { nome: 'MERCADO MODELO LTDA', codigoOrigem: '20', documento: '44555666000199', ativo: true, zona: 'superior' });
const CLIENTES = [A, B];
const folha = (id: string, extra: Partial<FolhaDigitalizada> = {}): FolhaDigitalizada => ({ id, clienteId: 'a', tipo: 'das', competencia: '2026-11', vencimento: null, codigo: null, valor: null, ...extra });
const PASTAS = [{ id: 'p10', nome: 'PADARIA EXEMPLO', nomePasta: '10 - PADARIA EXEMPLO', codigo: '10', arquivos: 0, pastas: 0, bytes: 0, mod: null }];

describe('o valor da folha', () => {
  it('lê o número brasileiro e o do OCR com ponto', () => {
    expect(valorDaFolha('1.234,56')).toBe(1234.56);
    expect(valorDaFolha('480,9')).toBe(480.9);
    expect(valorDaFolha('480.90')).toBe(480.9);
    expect(valorDaFolha('1.234')).toBe(1234);
    expect(valorDaFolha('95,30.')).toBe(95.3);
  });
  it('o que não é valor fica sem valor', () => {
    expect(valorDaFolha('')).toBeNull();
    expect(valorDaFolha(null)).toBeNull();
    expect(valorDaFolha('0,00')).toBeNull();
    expect(valorDaFolha('12a')).toBeNull();
  });
});

describe('a leitura da folha', () => {
  it('acha o cliente pelo CNPJ, o documento, o mês e o valor', () => {
    const l = lerFolha('Documento de Arrecadação do Simples Nacional CNPJ 11.222.333/0001-81 Período de Apuração 11/2026 Pagar até 21/12/2026 Valor Total do Documento R$ 480,90', CLIENTES);
    expect(l).toMatchObject({ clienteId: 'a', tipo: 'das', competencia: '2026-11', vencimento: '2026-12-21', valor: 480.9 });
  });
  it('a folha sem CNPJ de cliente fica sem cliente', () => {
    expect(lerFolha('DARF 99.999.999/0001-99 R$ 10,00', CLIENTES).clienteId).toBeNull();
  });
  it('a folha sem nada escrito não inventa', () => {
    expect(lerFolha('', CLIENTES)).toEqual({ clienteId: null, tipo: null, competencia: null, vencimento: null, codigo: null, valor: null });
  });
  it('sem o mês lido, a folha fica com o mês da tela', () => {
    expect(folhaDaLeitura('f1', lerFolha('', CLIENTES), '2026-12').competencia).toBe('2026-12');
  });
});

describe('os grupos', () => {
  it('um grupo por cliente e mês, na ordem; as sem cliente por último', () => {
    const g = gruposDasFolhas([folha('1', { clienteId: null }), folha('2'), folha('3', { clienteId: 'b' }), folha('4', { tipo: 'fgts' }), folha('5', { competencia: '2026-10' })]);
    expect(g.map(x => [x.clienteId, x.competencia, x.folhas.map(f => f.id)])).toEqual([
      ['a', '2026-11', ['2', '4']], ['b', '2026-11', ['3']], ['a', '2026-10', ['5']], [null, '2026-11', ['1']],
    ]);
  });
  it('a folha sem cliente não herda o cliente da anterior', () => {
    const g = gruposDasFolhas([folha('1'), folha('2', { clienteId: null })]);
    expect(g.map(x => x.clienteId)).toEqual(['a', null]);
  });
});

describe('o PDF e o destino', () => {
  const agora = new Date(2026, 11, 23, 14, 5);
  it('o nome diz os documentos, o mês e a hora', () => {
    expect(nomeDoPdfDigitalizado({ competencia: '2026-11', folhas: [folha('1'), folha('2', { tipo: 'fgts' }), folha('3')] }, agora)).toBe('DAS e FGTS 11-2026 (digitalizado 23-12 14h05).pdf');
    expect(nomeDoPdfDigitalizado({ competencia: '2026-11', folhas: [folha('1', { tipo: null })] }, agora)).toBe('Guias 11-2026 (digitalizado 23-12 14h05).pdf');
  });
  it('vai para a pasta do cliente pelo código; sem pasta no mapa, pelo nome do cadastro', () => {
    expect(destinoDoGrupo({ competencia: '2026-11' }, A, PASTAS)).toEqual({ competencia: '2026-11', cliente: '10 - PADARIA EXEMPLO', codigo: '10' });
    expect(destinoDoGrupo({ competencia: '2026-11' }, B, PASTAS)).toEqual({ competencia: '2026-11', cliente: 'MERCADO MODELO LTDA', codigo: '20' });
  });
  it('sem cliente, o arquivamento decide', () => {
    expect(destinoDoGrupo({ competencia: '2026-11' }, null, PASTAS)).toEqual({ competencia: '2026-11', cliente: '', codigo: '' });
  });
});

describe('a parada na rota', () => {
  const codigo = { tipo: 'boleto' as const, codigo: '858' };
  it('uma guia: o item com o valor, o vencimento, o código e a região do cliente', () => {
    const [g] = gruposDasFolhas([folha('1', { valor: 480.9, vencimento: '2026-12-21', codigo })]);
    expect(entregaDoGrupo(g, A)).toMatchObject({ modo: 'rota', competencia: '2026-11', vencimento: '2026-12-21', zona: 'central', itens: [{ tipo: 'DAS', valor: 480.9 }], codigoPagamento: codigo, foto: null });
  });
  it('duas guias: sem código para pagar e, com vencimentos diferentes, sem vencimento', () => {
    const [g] = gruposDasFolhas([folha('1', { vencimento: '2026-12-21', codigo }), folha('2', { tipo: 'fgts', vencimento: '2026-12-20', valor: 64.2 })]);
    const e = entregaDoGrupo(g, A);
    expect(e?.itens).toEqual([{ tipo: 'DAS', valor: null }, { tipo: 'FGTS', valor: 64.2 }]);
    expect(e?.codigoPagamento).toBeNull();
    expect(e?.vencimento).toBe('');
  });
  it('a folha sem documento só vai no PDF; sem cliente ou sem documento nenhum, não tem parada', () => {
    const [g] = gruposDasFolhas([folha('1'), folha('2', { tipo: null })]);
    expect(entregaDoGrupo(g, A)?.itens).toEqual([{ tipo: 'DAS', valor: null }]);
    expect(entregaDoGrupo(g, null)).toBeNull();
    expect(entregaDoGrupo(gruposDasFolhas([folha('1', { tipo: null })])[0], A)).toBeNull();
  });
  it('o documento sem valor (honorário) não leva valor', () => {
    const [g] = gruposDasFolhas([folha('1', { tipo: 'honorario', valor: 300 })]);
    expect(entregaDoGrupo(g, A)?.itens).toEqual([{ tipo: 'Honorário', valor: null }]);
  });
  it('o resumo', () => {
    expect(resumoDoGrupo({ folhas: [folha('1', { valor: 480.9 }), folha('2', { tipo: 'fgts' })] })).toMatch(/^DAS R\$\s480,90 · FGTS$/);
    expect(resumoDoGrupo({ folhas: [folha('1', { tipo: null }), folha('2', { tipo: null })] })).toBe('2 folhas');
  });
});
