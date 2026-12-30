// @vitest-environment jsdom
// Sem o botão do Mandei (30/12/2026): Clientes e Fornecedores mostram o que perguntar ao cliente, e o marcado no "+" não trava o
// Próximo da Tarefa. Dados inventados.
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { clientes as cl } from '@nads/core';
import { useFornecedores } from '../fornecedores/useFornecedores';
import { EnvioDoMes } from './EnvioDoMes';
import { useClientes } from './useClientes';
import { useEnvioDoMes } from './useEnvioDoMes';

const { requisitos, dados } = vi.hoisted(() => ({ requisitos: vi.fn(), dados: { dinamico: null as unknown } }));
const item: cl.ItemDoRazao = { data: '2026-12-10', nf: '501', descricao: 'Venda a prazo', valor: 150, status: 'aberto' };
const marcas = vi.hoisted(() => ({ doc: { contas: {} } as unknown }));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso: vi.fn(), toast: vi.fn(), modal: vi.fn() }) }));
vi.mock('../../../../../../comum/contabilDaEmpresa', () => ({ useContabilDaEmpresa: () => ({ dinamico: dados.dinamico, razaoDaConta: () => null }) }));
vi.mock('../../../../dados/clientes', () => ({ useMarcasDoMes: () => ({ doc: marcas.doc, carregado: true, salvar: vi.fn() }) }));
vi.mock('../../../../dados/repo', () => ({ useCadastro: () => ({ carregada: true, cadastro: {} }) }));
vi.mock('../../../../dados/extrator', () => ({ useExtratorDaEmpresa: () => ({ arquivos: [], extratos: [] }) }));
vi.mock('../contexto', () => {
  const etapa = { nome: 'EMPRESA TESTE', codigo: 9101, competencia: '2026-12', meses: ['2026-12'], dev: false };
  return { useEtapaAberta: () => etapa, useChaveDaEtapa: () => 'teste', useDadosDeTesteDaEtapa: () => [], useEtapaPeloBalancete: vi.fn(), useRequisitosDaEtapa: requisitos };
});
beforeEach(async () => {
  const { clientes: core } = await import('@nads/core');
  localStorage.clear(); requisitos.mockClear();
  dados.dinamico = null;
  marcas.doc = { contas: { '101': { nome: 'CLIENTE EXEMPLO', saldo: 150, situacao: 'conferido', perguntar: [core.chaveDoItem(item)], razao: { arquivo: 'razao.xls', notas: [], saldo: 150, devolucoes: 0, duplicadas: [], itens: [item] } } } };
});
afterEach(cleanup);

it('a relação mostra o que perguntar, sem botão nem nada do Mandei', () => {
  const { result } = renderHook(() => useEnvioDoMes());
  const { container } = render(<EnvioDoMes envio={result.current} />);
  expect(screen.getAllByText('CLIENTE EXEMPLO')).toHaveLength(2); // o mesmo de mentira nos dois lados
  expect(screen.getAllByText('NF 501').length).toBeGreaterThan(0);
  expect(container.textContent).not.toMatch(/mandei|ticket|enviar|envio/i);
  expect(container.querySelector('button')).toBeNull();
});

it('o que vai ser perguntado não trava o avançar, nem em Fornecedores', async () => {
  const { clientes: core } = await import('@nads/core');
  dados.dinamico = { nome: 'dinamico.xls', d: core.dinamicoCompletoDeTeste(['2026-12'], false) };
  for (const usar of [useClientes, useFornecedores]) {
    requisitos.mockClear();
    const { result } = renderHook(() => usar());
    expect(result.current.telas.map(t => t.rotulo)).toContain('A perguntar');
    expect(requisitos.mock.lastCall?.[0].faltam.join()).not.toMatch(/enviar/i);
  }
});
