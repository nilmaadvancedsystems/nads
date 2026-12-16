// A folha e as guias no LCDPR (07/12/2026). Valores fictícios.
import { describe, expect, it } from 'vitest';
import { anoDoLcdpr, comInss, configPadrao, folhaParaMarcar, itensDaFolha, juntarFolha, lancamentoDaFolha, lancamentoGuardado, marcarPagamento, mesVazio, type ItemDaFolha } from '.';

const item = (o: Partial<ItemDaFolha> = {}): ItemDaFolha => ({ id: 'folha-62-2026-08', tipo: 'folha', imovel: '001', competencia: '2026-08', data: '2026-09-04', valor: 1000, ...o });
const c = configPadrao();

describe('a folha do DP', () => {
  it('lê o documento do robô e deixa de fora o que não serve', () => {
    const json = JSON.stringify([item(), item({ valor: 0 }), item({ tipo: 'toString' as never }), item({ data: 'x' }), null, { ...item({ id: 'b' }), imovel: 3 }]);
    expect(itensDaFolha({ json }).map(i => [i.id, i.imovel])).toEqual([['folha-62-2026-08', '001'], ['b', '003']]);
    expect(itensDaFolha({ json: '[' })).toEqual([]);
    expect(itensDaFolha(undefined)).toEqual([]);
  });
  it('cada mês de folha ganha uma DARF do INSS, sem valor', () => {
    const r = comInss([item(), item({ id: 'f2', imovel: '002' }), item({ id: 'f3', competencia: '2026-12' })]);
    expect(r.filter(i => i.tipo === 'inss').map(i => [i.id, i.data, i.valor])).toEqual([['inss-2026-08', '2026-09-20', 0], ['inss-2026-12', '2027-01-20', 0]]);
  });
  it('o que falta marcar: sem os feitos e os que não chegaram; a guia, desde o começo do mês', () => {
    const itens = [item(), item({ id: 'futura', data: '2026-09-30' }), item({ id: 'guia', tipo: 'fgts', data: '2026-09-20' }), item({ id: 'feita', data: '2026-01-05' })];
    expect(folhaParaMarcar(itens, [{ folha: 'feita' }, {}], '2026-09-10').map(i => i.id)).toEqual(['folha-62-2026-08', 'guia']);
  });
  it('vira lançamento na conta e no imóvel, no mês em que pagou, uma vez só', () => {
    const l = lancamentoDaFolha(item({ tipo: 'rescisao', imovel: '003' }), { data: '2026-08-30', conta: '71', valor: 1000 }, c);
    expect(l).toMatchObject({ contaDeved: '710', contaCred: '71', imovel: '003', data: '2026-08-30', historico: 'Pagamento de Rescisão ref. 08/2026 - FAZENDA GAMELEIRA', revisar: false });
    const r = juntarFolha(mesVazio(62, '2026-08'), l)!;
    expect(r.lancamento.id).toBe(2026080001);
    expect(juntarFolha(r.mes, l)).toBeNull();
    expect(lancamentoGuardado(JSON.parse(JSON.stringify(r.lancamento)), '2026-08')).toEqual(r.lancamento);
    // corrigir o dia para outro mês leva o lançamento, que continua sendo o mesmo item
    expect(marcarPagamento(r.mes, mesVazio(62, '2026-09'), r.lancamento.id, { data: '2026-09-02', conta: '49' })!.destino.lancamentos[0]).toMatchObject({ folha: 'folha-62-2026-08', contaCred: '49' });
  });
  it('a guia das quatro fazendas não leva o nome de uma', () => {
    expect(lancamentoDaFolha(item({ tipo: 'fgts' }), { data: '2026-09-18', conta: '71', valor: 10 }, c).historico).toBe('Pagamento de FGTS ref. 08/2026');
  });
  it('o painel do ano conta o que falta marcar no mês', () => {
    const r = anoDoLcdpr(['2026-08', '2026-09'], new Map(), [], [item(), item({ id: 'x' })]);
    expect(r.map(m => m.folhaParaMarcar)).toEqual([0, 2]);
  });
});
