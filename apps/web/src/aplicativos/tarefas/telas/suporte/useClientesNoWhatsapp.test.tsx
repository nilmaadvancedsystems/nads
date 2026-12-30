// @vitest-environment jsdom
// O ViewModel do Nadszap com o banco de mentira: o encaminhar na fila, o pedido com a janela fechada, o redirecionado e a caixa
// que ficava aberta na troca de conversa.
import { robos } from '@nads/core';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConversaDoZap } from './ClientesNoWhatsapp';
import { avisoDoEncaminhar, useClientesNoWhatsapp, type VmDosClientes } from './useClientesNoWhatsapp';

type Lista = robos.ConversaNaTela[];
const falso = vi.hoisted(() => {
  const toast = vi.fn();
  const repo = {
    situacao: () => ({ chip: '' }), chaves: () => Promise.resolve({ numerosDeTeste: [] }),
    ouvirMinhas: vi.fn(), ouvirRecentes: vi.fn(), responder: vi.fn(), agir: vi.fn(() => Promise.resolve('feito')),
  };
  const equipe = [{ uid: 'u-chefe', nome: 'Chefe Teste', nivel: 'Diretor', departamento: 'fiscal' }, { uid: 'u-ana', nome: 'Ana Teste', nivel: '', departamento: 'fiscal' }].map(u => ({ ...u, ativo: true, papeis: [] }));
  return {
    toast, repo, equipe, retorno: { toast, modal: vi.fn() }, operador: { operador: { nome: 'Chefe Teste', nivel: 'Diretor' } },
    acesso: { equipe: () => ({ lista: equipe }), status: () => ({}), minhaFoto: () => '' }, empresas: { listarEmpresas: () => [] }, pessoal: { preferencia: () => '' },
  };
});
vi.mock('../../../robos/dados/repo', () => ({ conversasDoWhatsapp: () => falso.repo }));
vi.mock('../../casca/operador', () => ({ useOperador: () => falso.operador }));
vi.mock('../../dados/repo', () => ({ useAcesso: () => falso.acesso, useRepo: () => falso.empresas, useRepoPessoal: () => falso.pessoal }));
vi.mock('../../dados/notasDoFiscal.firestore', () => ({ roboDePcDoUsuario: () => null }));
vi.mock('../../../../comum/novidades', () => ({ useNovidade: () => false }));
vi.mock('@nads/ui', async original => ({ ...await original<typeof import('@nads/ui')>(), useRetorno: () => falso.retorno }));

const antes = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const conversa = (n: number, mais: Record<string, unknown> = {}) => robos.lerConversa('c' + n, {
  numero: '553899999000' + n, empresa: 'Empresa ' + n, codigo: String(n), ultimaEm: antes(5), ultimaDe: 'cliente', ultimaTexto: 'oi',
  mensagens: [{ de: 'cliente', texto: 'oi', em: antes(5), wid: 'w' + n }], ...mais,
});
const protocolo = (n: number, mais: Record<string, unknown> = {}) => ({ protocolo: '2026-00000' + n, setor: 'fiscal', status: 'aberto', abertoEm: antes(6), responsaveis: ['u-chefe'], passos: [], ...mais });

let vm: VmDosClientes, minhas: (l: Lista) => void, recentes: (l: Lista) => void;
function Tela({ ligada, conversa: comConversa }: { ligada: boolean; conversa?: boolean }) {
  vm = useClientesNoWhatsapp(ligada);
  return comConversa && vm.aberta ? <ConversaDoZap vm={vm} c={vm.aberta} /> : null;
}
beforeEach(() => {
  // quem vê todas as conversas (a lista fica no core)
  falso.equipe[0].nome = falso.operador.operador.nome = robos.QUEM_RESPONDE_TODOS[0];
  localStorage.clear(); vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-30T18:00:00Z')); // fora do almoço, que esconde o pedido
  Element.prototype.scrollTo = vi.fn();
  falso.repo.ouvirMinhas.mockImplementation((_so: unknown, f: typeof minhas) => { minhas = f; return () => undefined; });
  falso.repo.ouvirRecentes.mockImplementation((_so: unknown, _q: number, f: typeof recentes) => { recentes = f; return () => undefined; });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function encaminhar(respostas: (string | Error)[]) {
  for (const r of respostas) if (r instanceof Error) falso.repo.responder.mockRejectedValueOnce(r); else falso.repo.responder.mockResolvedValueOnce(r);
  render(<Tela ligada />);
  act(() => { minhas([]); recentes([conversa(1, { mensagens: respostas.map((_, i) => ({ de: 'cliente', texto: 'm' + i, em: antes(9 - i), wid: 'm' + i })) }), conversa(2)]); });
  act(() => vm.abrir('c1'));
  act(() => vm.selecionar());
  respostas.forEach((_, i) => act(() => vm.marcar('m' + i)));
  act(() => vm.encaminharSelecao());
  await act(async () => { vm.encaminharPara('c2'); await Promise.resolve(); });
}

it('encaminhar: a que ficou na fila não é dada como encaminhada', async () => {
  await encaminhar(['na-fila']);
  expect(falso.toast.mock.calls).toEqual([['O encaminhamento para Empresa 2 está na fila: o robô não respondeu.']]);
});

it('encaminhar várias: a falha no meio diz quantas já foram', async () => {
  await encaminhar(['feito', 'na-fila', new Error('sem conexão')]);
  expect(falso.toast).not.toHaveBeenCalled();
  expect(vm.erro).toBe('Não consegui encaminhar todas (1 de 3 foi, 1 está na fila): sem conexão');
});

it('o aviso do encaminhar', () => {
  expect(avisoDoEncaminhar('Empresa 2', 3, 0)).toBe('Encaminhada para Empresa 2.');
  expect(avisoDoEncaminhar('Empresa 2', 2, 1)).toBe('Para Empresa 2: 2 de 3 foram, 1 está na fila. O robô não respondeu.');
});

it('com a janela fechada, o pedido que um colega aceitou sai da tela', () => {
  const c = conversa(1, { esperaDe: ['u-chefe'], atendimento: protocolo(1) });
  const { rerender } = render(<Tela ligada />);
  act(() => { minhas([c]); recentes([c]); });
  expect(vm.pedidos).toHaveLength(1);
  rerender(<Tela ligada={false} />);
  expect(vm.pedidos).toHaveLength(1);
  act(() => minhas([])); // o colega aceitou: a conversa saiu da espera, e as recentes ficaram velhas
  expect(vm.pedidos).toHaveLength(0);
  expect(vm.eventos.pedidos).toHaveLength(0);
});

it('a redirecionada a outra pessoa não avisa quem passou; respondida pela equipe, volta a avisar', () => {
  const marca = { por: 'Chefe Teste', porUid: 'u-chefe', para: ['u-ana'], nota: '', em: antes(10) };
  render(<Tela ligada={false} />);
  act(() => minhas([conversa(1, { esperaDe: ['u-ana'], redirecionada: marca }), conversa(2, { esperaDe: ['u-ana'] })]));
  expect(vm.eventos.mensagens.map(e => e.conversa)).toEqual(['c2']);
  act(() => minhas([conversa(1, { esperaDe: ['u-ana'], redirecionada: marca, mensagens: [{ de: 'equipe', texto: 'pronto', em: antes(8) }, { de: 'cliente', texto: 'e agora?', em: antes(5) }] })]));
  expect(vm.eventos.mensagens.map(e => e.conversa)).toEqual(['c1']);
});

it('o frequente e o atendimento com outra pessoa não avisam quem vê todas; se ela é desativada, voltam a avisar', () => {
  const c1 = conversa(1, { esperaDe: ['u-ana'], frequente: { setor: 'fiscal', pessoa: 'u-ana', por: 'Chefe Teste', em: antes(60) } });
  const c2 = conversa(2, { esperaDe: ['u-ana'], atendimento: protocolo(2, { responsaveis: ['u-ana'], aceitoPor: { uid: 'u-ana', nome: 'Ana Teste', em: antes(4) } }) });
  const c3 = conversa(3, { esperaDe: ['u-ana'] });
  render(<Tela ligada={false} />);
  act(() => minhas([c1, c2, c3]));
  expect(vm.eventos.mensagens.map(e => e.conversa)).toEqual(['c3']);
  expect(vm.aviso?.id).toBe('c3');
  falso.equipe[1].ativo = false;
  try {
    act(() => minhas([c1, c2, c3].map(c => ({ ...c }))));
    expect(vm.eventos.mensagens.map(e => e.conversa)).toEqual(['c1', 'c2', 'c3']);
  } finally { falso.equipe[1].ativo = true; }
});

it('trocar de conversa fecha a caixa de encerrar, que agiria no outro cliente', () => {
  render(<Tela ligada conversa />);
  act(() => { minhas([]); recentes([1, 2].map(n => conversa(n, { atendimento: protocolo(n, { aceitoPor: { uid: 'u-chefe', nome: 'Chefe Teste', em: antes(4) } }) }))); });
  act(() => vm.abrir('c1'));
  fireEvent.click(screen.getAllByRole('button', { name: 'Mais opções' })[0]);
  fireEvent.click(screen.getByText('Encerrar atendimento'));
  expect(screen.getByText('Não deu para concluir')).toBeTruthy();
  act(() => vm.abrir('c2'));
  expect(vm.aberta?.id).toBe('c2');
  expect(screen.queryByText('Não deu para concluir')).toBeNull();
});
