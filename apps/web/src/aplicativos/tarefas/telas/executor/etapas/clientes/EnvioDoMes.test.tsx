// @vitest-environment jsdom
// O Envio do mês só sabe que o ticket foi criado: não diz que o e-mail saiu nem manda a uma tela que não existe (30/12/2026).
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BotaoDoEnvio, EnvioDoMes } from './EnvioDoMes';
import { useEnvioDoMes } from './useEnvioDoMes';

const { aviso, criarTicket, salvar } = vi.hoisted(() => ({
  aviso: vi.fn(), criarTicket: vi.fn(async () => ({ numero: 7 })), salvar: vi.fn(),
}));
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ aviso }), Icone: () => null }));
vi.mock('../../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana' } }) }));
vi.mock('../../../../../../comum/contabilDaEmpresa', () => ({ useContabilDaEmpresa: () => ({}) }));
vi.mock('../../../../dados/clientes', () => ({ useMarcasDoMes: () => ({ doc: {}, carregado: true, salvar }) }));
vi.mock('../../../../dados/mandei', () => ({ criarTicket }));
vi.mock('../../../../dados/repo', () => ({ useCadastro: () => ({ carregada: true, cadastro: { contato: { email: 'cliente@exemplo.com' } } }), useContatoDoEntregas: () => null }));
vi.mock('../contexto', () => ({ useEtapaAberta: () => ({ nome: 'EMPRESA TESTE', codigo: 9101, competencia: '2026-12', meses: ['2026-12'] }) }));
vi.mock('@nads/core', async original => {
  const core = await original<typeof import('@nads/core')>();
  return { ...core, clientes: { ...core.clientes, zeradasNoDinamico: () => [], ticketDoMes: () => ({ assunto: 'a', mensagem: 'm', itens: [] }),
    envioDoMes: () => ({ questoes: [{ lado: 'clientes', codigo: '101', marca: { nome: 'CLIENTE EXEMPLO', saldo: 150 } }], faltam: ['clientes'], assinaturas: { clientes: 'x' } }), perguntasDaQuestao: () => '', textoDasNotas: () => '' } };
});
afterEach(cleanup);

it('o aviso diz só que o ticket foi criado, e o ticket continua sendo criado', async () => {
  const { result } = renderHook(() => useEnvioDoMes());
  await act(async () => { await result.current.mandar(); });
  expect(criarTicket).toHaveBeenCalledTimes(1);
  expect(salvar).toHaveBeenCalledTimes(1);
  const { titulo, texto } = aviso.mock.calls[0][0] as { titulo: string; texto: string };
  expect(titulo).toMatch(/^Ticket .+ criado$/);
  expect(titulo + texto).not.toMatch(/enviado|Meus tickets/i);
});

it('a tela não afirma o envio depois do ticket', () => {
  const { result } = renderHook(() => useEnvioDoMes());
  const vm = { ...result.current, jaMandado: true, questoes: result.current.questoes.map(q => ({ ...q, jaFoi: true })) };
  const { container } = render(<><BotaoDoEnvio envio={vm} /><EnvioDoMes envio={vm} /></>);
  expect(container.querySelector('button')?.disabled).toBe(true);
  expect(container.textContent).toContain('Ticket criado');
  expect(container.textContent).not.toMatch(/Enviado|Meus tickets/);
});
