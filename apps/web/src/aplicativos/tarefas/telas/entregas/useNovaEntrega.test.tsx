// @vitest-environment jsdom
// Nova entrega: o código para pagar e as guias da pasta nunca passam de um cliente para o outro, e o vencimento é o da guia.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { entregas } from '@nads/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RepoEntregasDeDocumentos } from '../../dados/entregasDeDocumentos';
import { useNovaEntrega } from './useNovaEntrega';

const m = vi.hoisted(() => ({ repo: null as unknown, retorno: { aviso: () => undefined, modal: async () => false }, op: { admin: true }, lerPdf: null as unknown as (f: File) => Promise<{ texto: string; imagem: string | null }> }));
vi.mock('../../dados/repo', () => ({ useEntregasDeDocumentos: () => m.repo }));
vi.mock('@nads/ui', () => ({ useRetorno: () => m.retorno }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: m.op }) }));
// o "PDF" dos testes é o próprio texto
vi.mock('./arquivosDaEntrega', () => ({ lerPdfDaGuia: (f: File) => m.lerPdf(f), textoDoPdf: async (b: Uint8Array) => new TextDecoder().decode(b) }));

const cliente = (id: string, nome: string, codigo: string, documento: string) =>
  entregas.clienteDaRotaDoDocumento(id, { nome, codigoOrigem: codigo, documento, ativo: true, entrega: true, portalToken: 'tok-' + id });
const ALFA = cliente('c1', 'ALFA TESTE COMERCIO', '9101', '11222333000181'), BETA = cliente('c2', 'BETA TESTE SERVICOS', '9102', '22333444000190');
const blocos = ['86600000001', '23456000100', '23456789012', '34567890123'];
const LINHA = blocos.map(b => b + entregas.dvMod10(b)).join(' ');
const CODIGO = { tipo: 'boleto', codigo: LINHA };

type Achada = Awaited<ReturnType<RepoEntregasDeDocumentos['guiasDaPasta']>>[number];
const guia = (tipo: string, texto: string, tributo = ''): Achada =>
  ({ guia: entregas.GUIAS_DA_PASTA.find(g => g.tipo === tipo), tributo, arquivo: { i: texto, n: tipo + '.pdf' } }) as unknown as Achada;
let guias: Record<string, Achada[]> = {};
let lerDoDrive: (i: string) => Promise<string>;
const registrar = vi.fn(async (..._a: Parameters<RepoEntregasDeDocumentos['registrar']>) => ({ id: 'n1', resultado: 'servidor' as const }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 10, 12) });
  localStorage.clear();
  registrar.mockClear();
  m.op = { admin: true };
  guias = {};
  lerDoDrive = async i => i;
  m.lerPdf = async f => ({ texto: await new Response(f).text(), imagem: 'data:guia' });
  const clientes = { carregada: true, lista: [ALFA, BETA], erro: '' };
  m.repo = {
    exemplos: false, clientes: () => clientes, quem: () => ({ email: 'a@exemplo.com', nome: 'Ana', papeis: ['admin'] }), clientesCompletos: () => true,
    garantirTodosOsClientes: async () => undefined, doClienteNoMes: async () => [], competenciasFechadas: () => [], escritorio: () => ({}),
    guiasDaPasta: async (c: { id: string }) => guias[c.id] || [], boletoDoFinanceiro: async () => null,
    lerDoDrive: async (a: { i: string }) => { const t = await lerDoDrive(a.i); return { bytes: new TextEncoder().encode(t), base64: 'x', tamanho: 1 }; },
    registrar,
  };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const abrir = () => renderHook(() => useNovaEntrega()).result;
type Vm = ReturnType<typeof abrir>;
const pdf = (texto: string) => {
  const f = new File([texto], 'guia.pdf');
  m.lerPdf = async () => ({ texto, imagem: 'data:guia' });
  return [f];
};
const anexar = (vm: Vm, texto: string) => act(async () => { await vm.current.anexarPdf(pdf(texto)); });
const gravar = async (vm: Vm) => {
  await act(async () => { await vm.current.gravar(); });
  return registrar.mock.calls.at(-1)!;
};

it('tirar o PDF, ou anexar outro sem código, tira o código do anterior', async () => {
  const vm = abrir();
  act(() => vm.current.escolher(BETA));
  act(() => { vm.current.setModo('link'); vm.current.escolherDocumento('das'); });
  await anexar(vm, 'DAS ALFA TESTE COMERCIO ' + LINHA);
  act(() => vm.current.tirarFoto());
  act(() => vm.current.escolher(BETA));
  await anexar(vm, 'papel digitalizado');
  expect((await gravar(vm))[0].codigoPagamento).toBeNull();
  // sem tirar: o PDF novo entra no lugar do anterior
  act(() => vm.current.escolher(BETA));
  act(() => { vm.current.setModo('link'); vm.current.escolherDocumento('das'); });
  await anexar(vm, 'guia ' + LINHA);
  await anexar(vm, 'papel digitalizado');
  expect((await gravar(vm))[0].codigoPagamento).toBeNull();
});

it('o PDF que não cita cliente guarda o código para o cliente escolhido depois; o que cita outro, não', async () => {
  const vm = abrir();
  await anexar(vm, 'DAS sem nome ' + LINHA);
  act(() => vm.current.digitarCliente('BET'));
  act(() => vm.current.escolher(BETA));
  act(() => vm.current.escolherDocumento('das'));
  expect((await gravar(vm))[0].codigoPagamento).toEqual(CODIGO);
  await anexar(vm, 'DAS ALFA TESTE COMERCIO ' + LINHA);
  expect(vm.current.escolhido?.id).toBe('c1');
  act(() => vm.current.digitarCliente('BET'));
  act(() => vm.current.escolher(BETA));
  act(() => vm.current.escolherDocumento('das'));
  expect((await gravar(vm))[0].codigoPagamento).toBeNull();
});

it('trocar de cliente tira o que veio da pasta do anterior e deixa o que foi marcado à mão', async () => {
  guias.c1 = [guia('das', 'Vencimento: 21/12/2026 R$ 50,00 ' + LINHA), guia('fgts', 'Vencimento: 21/12/2026 R$ 70,00')];
  const vm = abrir();
  act(() => vm.current.escolher(ALFA));
  act(() => vm.current.escolherDocumento('das'));
  await act(async () => { await vm.current.puxarGuiasDaPasta(); });
  expect(vm.current.linhas.map(l => [l.chave, l.valor])).toEqual(expect.arrayContaining([['das', '50,00'], ['fgts', '70,00']]));
  // escolher o mesmo cliente de novo não perde nada
  act(() => vm.current.escolher(ALFA));
  expect(vm.current.linhas).toHaveLength(2);
  act(() => vm.current.digitarCliente('B'));
  act(() => vm.current.escolher(BETA));
  expect(vm.current.linhas.map(l => [l.chave, l.valor])).toEqual([['das', '']]);
  const [nova, anexos] = await gravar(vm);
  expect(nova.codigoPagamento).toBeNull();
  expect(nova.vencimento).toBe('2027-01-20');
  expect(anexos).toEqual([]);
});

it('trocar de cliente no meio da busca: a guia que chega depois não entra, e o primeiro cliente pode puxar de novo', async () => {
  guias.c1 = [guia('das', 'Vencimento: 21/12/2026 R$ 50,00 ' + LINHA)];
  let soltar = () => undefined as void;
  lerDoDrive = i => new Promise(ok => { soltar = () => ok(i); });
  const vm = abrir();
  act(() => vm.current.escolher(ALFA));
  let busca!: Promise<void>;
  act(() => { busca = vm.current.puxarGuiasDaPasta(); });
  await waitFor(() => expect(vm.current.guiasStatus).toContain('Puxando'));
  act(() => vm.current.digitarCliente('B'));
  act(() => vm.current.escolher(BETA));
  expect(vm.current.puxandoGuias).toBe(false);
  await act(async () => { soltar(); await busca; });
  expect(vm.current.linhas).toEqual([]);
  expect(vm.current.vencimento).toBe('');
  expect(vm.current.guiasStatus).toBe('');
  lerDoDrive = async i => i;
  act(() => vm.current.escolher(ALFA));
  await act(async () => { await vm.current.puxarGuiasDaPasta(); });
  expect(vm.current.linhas.map(l => l.chave)).toEqual(['das']);
});

it('o mesmo documento para vários clientes: o segundo também sai com o vencimento', async () => {
  const vm = abrir();
  act(() => vm.current.escolher(ALFA));
  act(() => vm.current.escolherDocumento('das'));
  expect((await gravar(vm))[0].vencimento).toBe('2027-01-20');
  act(() => vm.current.escolher(BETA));
  // o digitado neste não passa para o próximo; o da regra volta
  act(() => vm.current.setVencimento('05/01/2027'));
  expect((await gravar(vm))[0].vencimento).toBe('2027-01-05');
  expect(vm.current.vencimento).toBe('20/01/2027');
  // regras diferentes juntas: em branco, como sempre (junho de 2027 tem o dia 20 num domingo)
  act(() => { vm.current.setCompetencia('2027-05'); vm.current.escolherDocumento('fgts'); });
  act(() => vm.current.escolher(ALFA));
  expect((await gravar(vm))[0].vencimento).toBe('');
  expect(vm.current.vencimento).toBe('');
});

it('a guia da pasta sem a data lida: o vencimento estimado é o do mês da guia, e o impresso em outra vale mais', async () => {
  guias.c1 = [guia('das', 'R$ 50,00')];
  const vm = abrir();
  act(() => vm.current.escolher(ALFA));
  await act(async () => { await vm.current.puxarGuiasDaPasta(); });
  expect(vm.current.competencia).toBe('2026-12');
  expect(vm.current.vencimento).toBe('21/12/2026');
  // DAS (posterga) e FGTS (antecipa) com datas diferentes: em branco
  guias.c2 = [guia('das', 'R$ 50,00'), guia('fgts', 'R$ 70,00')];
  act(() => vm.current.escolher(BETA));
  await act(async () => { await vm.current.puxarGuiasDaPasta(); });
  expect(vm.current.vencimento).toBe('');
  guias.c1 = [guia('fgts', 'Vencimento: 18/12/2026 R$ 70,00'), guia('das', 'R$ 50,00')];
  act(() => vm.current.escolher(ALFA));
  await act(async () => { await vm.current.puxarGuiasDaPasta(); });
  expect(vm.current.vencimento).toBe('18/12/2026');
});

it('trocar para o outro cadastro do mesmo CNPJ não perde o código', async () => {
  const MESMO = cliente('c3', 'ALFA TESTE FAZENDA', '9103', '11222333000181');
  (m.repo as { clientes: () => { lista: unknown[] } }).clientes().lista.push(MESMO);
  const vm = abrir();
  await anexar(vm, 'DAS CNPJ 11.222.333/0001-81 ' + LINHA);
  expect(vm.current.escolhido?.id).toBe('c1');
  act(() => vm.current.digitarCliente('9103'));
  act(() => vm.current.escolher(MESMO));
  act(() => { vm.current.setModo('link'); vm.current.escolherDocumento('das'); });
  expect((await gravar(vm))[0].codigoPagamento).toEqual(CODIGO);
});

it('o ano da guia ainda sem mapa no Drive: diz isso, sem erro', async () => {
  (m.repo as { guiasDaPasta: unknown }).guiasDaPasta = async () => { throw new Error(entregas.anoAindaNaoLido('2027')); };
  const vm = abrir();
  act(() => vm.current.escolher(ALFA));
  await act(async () => { await vm.current.puxarGuiasDaPasta(); });
  expect(vm.current.guiasStatus).toBe('A pasta de 2027 do Drive ainda não foi lida pelo robô.');
});

it('quem não é admin põe na rota, mas não cadastra cliente novo (30/12/2026)', async () => {
  m.op = { admin: false };
  (m.repo as { quem: unknown }).quem = () => ({ email: 'b@exemplo.com', nome: 'Bia', papeis: ['fiscal'] });
  const vm = abrir();
  act(() => vm.current.digitarCliente('empresa que não existe'));
  expect(vm.current.oferecerNovo).toBe(false);
  await act(async () => { await vm.current.gravar(); });
  expect(vm.current.erros.cliente).toContain('Cliente avulso');
  act(() => vm.current.escolher(ALFA));
  act(() => vm.current.escolherDocumento('das'));
  const [nova] = await gravar(vm);
  expect(nova.para).toMatchObject({ tipo: 'cliente', cliente: { id: 'c1' } });
});
