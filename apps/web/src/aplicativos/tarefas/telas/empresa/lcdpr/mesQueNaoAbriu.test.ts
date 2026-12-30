// @vitest-environment jsdom
// As telas do LCDPR com um mês que não abriu (30/12/2026): dizem o erro em vez de ficar em "Carregando" sem fim, e o lançamento
// digitado não se perde. E o Desfazer, que não leva junto o pagamento marcado depois. Dados inventados.
import { lcdpr } from '@nads/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarLcdprMemoria, type MesNoBanco, type RepoLcdpr } from '../../../dados/lcdpr';
import { useAnoDoLcdpr } from './useAnoDoLcdpr';
import { useBiparNotas } from './useBiparNotas';
import { useConferirPapeis } from './useConferirPapeis';
import { folhaQueFalta } from './useFolhaDoLcdpr';
import { useJanelaDoLancamento } from './useJanelaDoLancamento';
import { useLancamentosLcdpr } from './useLancamentosLcdpr';
import { abrirMeses, lerSessao } from './useSessaoDoLcdpr';

const h = vi.hoisted(() => ({ repo: null as unknown, sieg: { notas: null as unknown, pedido: null as unknown }, aviso: vi.fn(), toast: vi.fn() }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso: h.aviso, toast: h.toast, modal: async () => false }), useCarregando: () => {}, baixarBytes: () => {} }));
vi.mock('../../../../../comum/guardado', async () => { const { useState } = await import('react'); return { useGuardado: (_c: string, v: unknown) => useState(v) }; });
vi.mock('../../../../../comum/leitorDeCodigo', () => ({ leCodigoPelaCamera: () => false, useLeitorDeCodigo: () => ({ erro: '', aberta: false }) }));
vi.mock('../../../dados/fonte', () => ({ repoDoLcdpr: () => h.repo }));
vi.mock('../../../dados/repo', () => ({
  useLcdpr: () => h.repo,
  useSieg: () => ({ robo: () => ({ ligado: true }), notas: () => ({ carregadas: true, dados: h.sieg.notas }), pedido: () => h.sieg.pedido, pedirXmls: async () => {}, versao: () => 0 }),
  useCadastro: () => ({ plano: null }),
}));

// a empresa com LCDPR nos exemplos (a que tem folha)
const EMPRESA = [...Array(2000).keys()].find(n => lcdpr.temLcdpr(n))!;
const hoje = new Date(), MES = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
const NAO_ABRIU = { carregado: false, salvando: false, erro: 'Sem conexão com o banco.' };
let repo: RepoLcdpr;
const naoAbre = (carregando = false) => { repo.mes = (e, c): MesNoBanco => ({ ...NAO_ABRIU, erro: carregando ? '' : NAO_ABRIU.erro, mes: lcdpr.mesVazio(e, c) }); };

beforeEach(() => { repo = criarLcdprMemoria(); h.repo = repo; h.sieg = { notas: null, pedido: null }; h.aviso.mockReset(); h.toast.mockReset(); abrirMeses(null, []); abrirMeses(EMPRESA, [MES]); });
afterEach(cleanup);

describe('quem espera o mês sai da espera com o erro', () => {
  it('o Bipar notas', () => {
    naoAbre();
    const { result } = renderHook(() => useBiparNotas({ current: null }));
    act(() => { result.current.setDigitado('123'); });
    act(() => { result.current.procurarDigitado(); });
    expect(result.current.procurando).toBe(false);
    expect(result.current.naoAchou).toBe(NAO_ABRIU.erro);
  });
  it('a folha: o erro, e não tudo como se faltasse marcar', () => {
    naoAbre();
    expect(folhaQueFalta(repo, EMPRESA)).toEqual({ carregando: false, erro: NAO_ABRIU.erro, itens: [] });
    naoAbre(true);
    expect(folhaQueFalta(repo, EMPRESA)).toEqual({ carregando: true, erro: '', itens: [] });
  });
  it('o painel do ano', () => {
    naoAbre();
    const { result } = renderHook(() => useAnoDoLcdpr());
    expect(result.current).toMatchObject({ carregando: false, erro: NAO_ABRIU.erro, linhas: [] });
  });
  it('o Conferir papéis', () => {
    naoAbre();
    const { result } = renderHook(() => useConferirPapeis());
    expect(result.current).toMatchObject({ carregando: false, erro: NAO_ABRIU.erro });
  });
});

describe('o Novo lançamento', () => {
  const digitar = () => {
    const fechar = vi.fn();
    const r = renderHook(() => useJanelaDoLancamento('novo', fechar, { data: '01/' + MES.slice(5) + '/' + MES.slice(0, 4), valor: '10,00', contaDeved: '875', contaCred: '1010', historico: 'TESTE', cnpj: '11222333000181', fornecedor: 'FORNECEDOR FICTICIO' }));
    expect(r.result.current.faltam).toEqual([]);
    return { ...r, fechar };
  };
  it('com o mês que não chegou: avisa, não fecha e guarda o rascunho', () => {
    naoAbre();
    const excluir = vi.spyOn(repo, 'excluirRascunho'), salvar = vi.spyOn(repo, 'salvarMes');
    const { result, fechar } = digitar();
    act(() => { result.current.salvar(); });
    expect(h.aviso).toHaveBeenCalledTimes(1);
    expect(h.toast).not.toHaveBeenCalled();
    expect(fechar).not.toHaveBeenCalled();
    expect(excluir).not.toHaveBeenCalled();
    expect(salvar).not.toHaveBeenCalled();
  });
  it('com o mês aberto, inclui e fecha', () => {
    const { result, fechar } = digitar();
    act(() => { result.current.salvar(); });
    expect(lerSessao().lancamentos).toHaveLength(1);
    expect(fechar).toHaveBeenCalled();
  });
});

describe('o Desfazer da lista', () => {
  const nota = (n: number, mais: Partial<lcdpr.Lancamento> = {}): lcdpr.Lancamento => ({
    id: lcdpr.baseDoMes(MES) + n, origem: 'NF', data: MES + '-01', documento: String(n), cnpj: '11222333000181', fornecedor: 'PECAS FICTICIAS', categoria: '', contaDeved: '', contaCred: '35', codHist: '',
    historico: 'REVISAR', valor: 100, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: true, origemRegra: 'Nenhuma', ...mais,
  });
  const abrir = () => {
    repo.salvarMes({ ...repo.mes(EMPRESA, MES).mes, lancamentos: [nota(1), nota(2)] }, () => undefined);
    const r = renderHook(() => useLancamentosLcdpr());
    act(() => { r.result.current.marcarVisiveis(true); });
    r.rerender();
    return r;
  };
  const cats = lcdpr.configPadrao().categorias;

  it('da classificação: o pagamento marcado depois fica', async () => {
    const r = abrir();
    act(() => { r.result.current.classificarSelecao(cats[0].nome); });
    await act(() => repo.pagar(EMPRESA, nota(1).id, { data: MES + '-01', conta: '1010', valor: 90 }));
    act(() => { r.result.current.voltarDesfeito(); });
    const [a, b] = lerSessao().lancamentos;
    expect(a).toEqual(nota(1, { emissao: MES + '-01', contaCred: '1010', valor: 90 }));
    expect(b).toEqual(nota(2));
  });
  it('da classificação: a que foi reclassificada depois fica como está', () => {
    const r = abrir();
    act(() => { r.result.current.classificarSelecao(cats[0].nome); });
    act(() => { r.result.current.escolherCategoria(nota(1).id, cats[1].nome); });
    act(() => { r.result.current.voltarDesfeito(); });
    expect(lerSessao().lancamentos[0]).toEqual(lcdpr.aplicarCategoria(nota(1), cats[1].nome, cats));
    expect(lerSessao().lancamentos[1]).toEqual(nota(2));
  });
  it('do Pagar com: o pagamento marcado depois no mesmo banco também fica', async () => {
    const r = abrir();
    act(() => { r.result.current.pagarSelecaoCom('1010'); });
    await act(() => repo.pagar(EMPRESA, nota(1).id, { data: MES + '-01', conta: '1010' }));
    act(() => { r.result.current.voltarDesfeito(); });
    expect(lerSessao().lancamentos.map(l => l.contaCred)).toEqual(['1010', '35']);
  });
  it('do Pagar com: volta a conta só de quem não teve o pagamento marcado em outra', async () => {
    const r = abrir();
    act(() => { r.result.current.pagarSelecaoCom('40'); });
    await act(() => repo.pagar(EMPRESA, nota(1).id, { data: MES + '-01', conta: '1010' }));
    act(() => { r.result.current.voltarDesfeito(); });
    expect(lerSessao().lancamentos.map(l => l.contaCred)).toEqual(['1010', '35']);
  });
});

describe('o Puxar do SIEG com o mês ainda a caminho', () => {
  // o robô termina enquanto o mês não chegou (as notas vêm no formato antigo: só interessa a hora em que são usadas)
  const comRepoAoVivo = async () => {
    const { useSyncExternalStore } = await import('react');
    const r = renderHook(() => { useSyncExternalStore(repo.assinar, repo.versao, repo.versao); return useLancamentosLcdpr(); });
    await act(() => r.result.current.puxarDoSieg());
    return r;
  };
  const terminou = () => { h.sieg = { notas: { em: '2026-12-01T10:00:00.000Z' }, pedido: { id: 'p1', status: 'concluido' } }; };
  const sinal = () => act(() => repo.salvarMes(lcdpr.mesVazio(EMPRESA, '2020-01'), () => undefined));

  it('espera o mês chegar e usa as notas uma vez só', async () => {
    const r = await comRepoAoVivo();
    const mesDeVerdade = repo.mes;
    naoAbre(true);
    terminou();
    r.rerender();
    expect(h.aviso).not.toHaveBeenCalled();
    repo.mes = mesDeVerdade;
    sinal();
    r.rerender();
    sinal();
    expect(h.aviso).toHaveBeenCalledTimes(1);
    expect(h.aviso.mock.calls[0][0].titulo).toBe('O robô ainda é o antigo');
    expect(r.result.current.sieg.baixando).toBe(false);
  });
  it('o mês não abriu: avisa uma vez e para de esperar', async () => {
    const r = await comRepoAoVivo();
    naoAbre();
    terminou();
    r.rerender();
    r.rerender();
    expect(h.aviso).toHaveBeenCalledTimes(1);
    expect(h.aviso.mock.calls[0][0].titulo).toMatch(/não entraram/);
    expect(r.result.current.sieg.baixando).toBe(false);
  });
});
