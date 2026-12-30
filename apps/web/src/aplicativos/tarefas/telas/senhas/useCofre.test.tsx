// @vitest-environment jsdom
// O pedido sozinho do cofre nunca apaga a cópia nem troca a chave que funciona; e a conta gov.br aberta não volta a senha que
// outra pessoa trocou no meio. A criptografia é a de verdade; o banco e o navegador são imitados, com tudo inventado.
import { cofre as c } from '@nads/core';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarCofreMemoria, type RepoCofre } from '../../dados/cofre';

const m = vi.hoisted(() => ({ repo: null as unknown, privada: null as unknown, trocas: 0, rede: Promise.resolve(), equipe: { carregada: true, lista: [] as { uid: string; nome: string; ativo: boolean }[] }, retorno: { toast: vi.fn(), modal: async (o: { botoes: { valor: unknown }[] }) => o.botoes[1].valor } }));
vi.mock('../../dados/chaveLocal', () => ({
  idDaChave: (u: string) => u + '-ap',
  lerChavePrivada: async () => { await new Promise(r => setTimeout(r, 3)); return m.privada; },
  guardarChavePrivada: async (_: string, k: unknown) => { m.privada = k; m.trocas++; },
}));
vi.mock('../../dados/rede', () => ({ ondeEstou: async () => { await m.rede; return { ip: '192.0.2.1', cidade: '' }; } }));
vi.mock('../../dados/repo', async () => {
  const { useSyncExternalStore } = await import('react');
  return { useAcesso: () => ({ equipe: () => m.equipe }), useCofreRepo: () => { const r = m.repo as RepoCofre; useSyncExternalStore(r.assinar, r.versao); return r; } };
});
vi.mock('@nads/ui', () => ({ useRetorno: () => m.retorno }));
vi.mock('./imprimirCodigo', () => ({ imprimirCodigoDoCofre: () => true }));
const { useCofre } = await import('./useCofre');
const { useContasGov } = await import('./useContasGov');

const espera = (n: number) => act(async () => { await new Promise(r => setTimeout(r, n)); });
let seq = 0;

/** O cofre criado por uma colega, com esta pessoa liberada (ou não); `chegar` entrega os dados do banco à tela. */
async function banco(o: { liberada?: boolean; versaoDaCopia?: number; registro?: boolean } = {}) {
  const eu = { uid: 'pessoa' + ++seq, nome: 'Ana Teste' };
  const id = eu.uid + '-ap';
  const chave = await c.novaChaveDoCofre();
  const par = await c.novoParDaPessoa(), colega = await c.novoParDaPessoa();
  const memoria = criarCofreMemoria(() => eu);
  await memoria.criar({ versao: o.versaoDaCopia ? o.versaoDaCopia + 1 : 1, criadoEm: '2026-01-01', criadoPor: 'Bia Teste', recuperacao: await c.trancarComCodigo(chave, 'CODIGO') },
    { id: 'colega-ap', nome: 'Bia Teste', publica: colega.publica, criadaEm: '2026-01-01', trancada: await c.trancarPara(chave, colega.publica), versao: 1 });
  if (o.registro !== false) await memoria.registrarChave({ id, nome: eu.nome, publica: par.publica, criadaEm: '2026-01-01', ...(o.liberada === false ? {} : { trancada: await c.trancarPara(chave, par.publica), versao: o.versaoDaCopia || 1 }) });
  let chegou = true;
  const repo: RepoCofre = { ...memoria, exemplos: false, carregado: () => chegou, config: () => (chegou ? memoria.config() : null), pessoas: () => (chegou ? memoria.pessoas() : []), itens: () => memoria.itens() };
  const pedidos = vi.spyOn(repo, 'registrarChave');
  m.repo = repo;
  m.privada = par.privada;
  m.trocas = 0;
  const avisar = () => act(async () => { chegou = true; await memoria.marcarAcesso('colega-ap', { em: '', ip: '', navegador: '' }); });
  return { id, repo, memoria, chave, pedidos, minha: () => memoria.pessoas().find(p => p.id === id), segurar: () => { chegou = false; }, avisar };
}

beforeEach(() => { localStorage.clear(); m.retorno.toast.mockClear(); m.equipe.lista = []; m.rede = Promise.resolve(); });
afterEach(() => cleanup());

it('com a cópia e a chave boas, os dados chegando depois da tela não viram um pedido novo', async () => {
  const b = await banco();
  b.segurar();
  const { result } = renderHook(() => useCofre());
  await espera(30);
  await b.avisar();
  await waitFor(() => expect(result.current.estado).toBe('aberto'));
  await espera(30);
  expect(b.pedidos).not.toHaveBeenCalled();
  expect(m.trocas).toBe(0);
  expect(b.minha()?.trancada).toBeTruthy();
});

it('com a cópia de uma versão velha e a chave boa, só espera a liberação', async () => {
  const b = await banco({ versaoDaCopia: 1 });
  const { result } = renderHook(() => useCofre());
  await espera(60);
  expect(result.current.estado).toBe('aguardando');
  expect(b.pedidos).not.toHaveBeenCalled();
  expect(m.trocas).toBe(0);
});

it('continua pedindo sozinho sem a chave, sem o registro e com a cópia que não abre', async () => {
  for (const caso of ['sem chave', 'sem registro', 'não abre'] as const) {
    const b = await banco({ registro: caso !== 'sem registro' });
    if (caso === 'sem chave') m.privada = null;
    if (caso === 'não abre') m.privada = (await c.novoParDaPessoa()).privada;
    const { result, unmount } = renderHook(() => useCofre());
    await waitFor(() => expect(b.pedidos, caso).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.estado, caso).toBe('aguardando'));
    // a colega libera o pedido: abre
    await act(async () => { await b.memoria.liberar(b.id, await c.trancarPara(b.chave, b.minha()!.publica), 1, 'Bia Teste'); });
    await waitFor(() => expect(result.current.estado, caso).toBe('aberto'));
    unmount();
  }
});

it('resetar a chave: a versão nova chega antes da cópia, e ninguém perde a cópia', async () => {
  const b = await banco();
  const { result } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('aberto'));
  // como o Firestore: cada ouvinte avisa por vez, antes de a gravação voltar
  b.repo.trocarChave = async (config, chaves, itens) => {
    await b.memoria.salvarConfig(config);
    await new Promise(r => setTimeout(r, 30));
    await b.memoria.trocarChave(config, chaves, itens);
    await new Promise(r => setTimeout(r, 30));
  };
  await act(async () => { await result.current.resetarTudo(); });
  await espera(30);
  expect(result.current.estado).toBe('aberto');
  expect(b.pedidos).not.toHaveBeenCalled();
  expect(m.trocas).toBe(0);
  expect(b.minha()).toMatchObject({ versao: 2, trancada: expect.any(String) });
});

it('criar o cofre: a configuração chega antes da primeira cópia, e a chave de quem criou fica', async () => {
  const eu = { uid: 'criador' + ++seq, nome: 'Ana Teste' };
  const memoria = criarCofreMemoria(() => eu);
  const repo: RepoCofre = { ...memoria, exemplos: false, criar: async (config, primeira) => {
    await memoria.salvarConfig(config);
    await new Promise(r => setTimeout(r, 30));
    await memoria.criar(config, primeira);
  } };
  const pedidos = vi.spyOn(repo, 'registrarChave');
  m.repo = repo; m.privada = null; m.trocas = 0;
  const { result } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('novo'));
  await act(async () => { await result.current.criar(); });
  await espera(800);
  expect(result.current.estado).toBe('aberto');
  expect(pedidos).not.toHaveBeenCalled();
  expect(m.trocas).toBe(1);
});

it('abrir com o código enquanto o pedido sozinho ainda corre: fica a chave de quem abriu', async () => {
  const b = await banco({ registro: false });
  m.privada = null;
  // a rede segura o pedido no meio, até a pessoa abrir com o código
  let soltar = () => undefined as void;
  m.rede = new Promise<void>(ok => { soltar = ok; });
  const { result } = renderHook(() => useCofre());
  await waitFor(() => expect(m.trocas).toBe(1));
  expect(result.current.estado).toBe('sem-chave');
  await act(async () => { await result.current.recuperar('CODIGO'); });
  soltar();
  await espera(60);
  expect(result.current.estado).toBe('aberto');
  // a cópia do banco abre com a chave deste navegador
  await expect(c.destrancar(b.minha()!.trancada!, m.privada as CryptoKey)).resolves.toBeTruthy();
});

// o acesso tirado (o dono, 30/12/2026): fica tirado até alguém liberar de novo de propósito
const marcaDaPessoa = (id: string): c.AcessoTirado => ({ alvo: c.uidDoLogin(id), tirado: 'pessoa', nome: 'Ana Teste', tiradoPor: 'Bia Teste', tiradoEm: '2026-12-30T12:00:00Z' });
const comEquipe = (...ativos: string[]) => { m.equipe.lista = ativos.map(uid => ({ uid, nome: uid, ativo: true })); };

it('tirado com a aba aberta: fecha na hora, não pede de novo nem com outra chave, e o código não devolve', async () => {
  const b = await banco();
  comEquipe('colega', c.uidDoLogin(b.id));
  const { result, unmount } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('aberto'));
  await act(async () => { await b.repo.tirar(marcaDaPessoa(b.id), [b.id]); });
  await waitFor(() => expect(result.current.estado).toBe('tirado'));
  expect(await result.current.ler('EMPRESA INVENTADA')).toBeNull();
  await act(async () => { await result.current.recuperar('CODIGO'); await result.current.pedirAcesso(); });
  expect(result.current.podeUsarCodigo).toBe(false);
  unmount();
  // recarregou, com o navegador limpo
  m.privada = null;
  const depois = renderHook(() => useCofre());
  await espera(60);
  expect(depois.result.current.estado).toBe('tirado');
  expect(b.pedidos).not.toHaveBeenCalled();
  expect(b.repo.tirados()).toHaveLength(1);
  // alguém libera de novo: pede sozinho, e abre quando a cópia chega
  await act(async () => { await b.repo.devolver([c.uidDoLogin(b.id)]); });
  await waitFor(() => expect(depois.result.current.estado).toBe('aguardando'));
  await act(async () => { await b.memoria.liberar(b.id, await c.trancarPara(b.chave, b.minha()!.publica), 1, 'Bia Teste'); });
  await waitFor(() => expect(depois.result.current.estado).toBe('aberto'));
});

it('sem mais ninguém ativo com o cofre, o código volta a valer para quem foi tirado', async () => {
  const b = await banco();
  // a colega que ainda tem a cópia já não é da equipe ativa
  comEquipe(c.uidDoLogin(b.id));
  await b.repo.tirar(marcaDaPessoa(b.id), [b.id]);
  const { result } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('tirado'));
  expect(result.current.podeUsarCodigo).toBe(true);
  await act(async () => { await result.current.recuperar('CODIGO'); });
  await waitFor(() => expect(result.current.estado).toBe('aberto'));
  expect(b.repo.tirados()).toHaveLength(0);
});

it('a lista da equipe que não carregou não abre o código para quem foi tirado', async () => {
  const b = await banco();
  await b.repo.tirar(marcaDaPessoa(b.id), [b.id]);
  const { result } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('tirado'));
  expect(result.current.podeUsarCodigo).toBe(false);
});

it('resetar: quem foi tirado com a janela de confirmar aberta não leva a chave nova; e quem reseta, se for o tirado, não reseta', async () => {
  const b = await banco();
  const { result, rerender } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('aberto'));
  const trocas = vi.spyOn(b.repo, 'trocarChave');
  const modal = m.retorno.modal;
  const comTirado = async (marca: c.AcessoTirado, login: string) => {
    let primeira = true;
    m.retorno.modal = async o => { if (primeira) { primeira = false; await act(async () => { await b.repo.tirar(marca, [login]); }); } return modal(o); };
    rerender();
    try { await act(async () => { await result.current.resetarTudo(); }); } finally { m.retorno.modal = modal; }
  };
  await comTirado({ ...marcaDaPessoa('colega-ap'), nome: 'Bia Teste' }, 'colega-ap');
  expect(trocas).toHaveBeenCalledTimes(1);
  expect(trocas.mock.calls[0][1].map(k => k.id)).toEqual([b.id]);
  m.retorno.toast.mockClear();
  await comTirado(marcaDaPessoa(b.id), b.id);
  expect(trocas).toHaveBeenCalledTimes(1);
  expect(m.retorno.toast).not.toHaveBeenCalled();
});

it('tirar vale para a pessoa inteira, sai da lista e do reset, e Liberar de novo limpa', async () => {
  const b = await banco();
  const casa = await c.novoParDaPessoa();
  await b.memoria.registrarChave({ id: 'colega-casa', nome: 'Bia Teste', publica: casa.publica, criadaEm: '2026-01-02', trancada: await c.trancarPara(b.chave, casa.publica), versao: 1 });
  const { result } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('aberto'));
  // o próprio login deste computador não se tira
  await act(async () => { await result.current.tirarAcesso(b.minha()!); });
  expect(b.repo.tirados()).toHaveLength(0);
  await act(async () => { await result.current.tirarAcesso(b.memoria.pessoas().find(p => p.id === 'colega-ap')!); });
  expect(b.memoria.pessoas().map(p => p.id)).toEqual([b.id]);
  expect(result.current.tirados).toMatchObject([{ alvo: 'colega', tirado: 'pessoa', nome: 'Bia Teste', tiradoPor: 'Ana Teste' }]);
  // uma aba antiga dela ainda regravou a chave: não conta como acesso nem como pedido, e o reset não a leva
  await act(async () => { await b.memoria.registrarChave({ id: 'colega-novo', nome: 'Bia Teste', publica: casa.publica, criadaEm: '2026-01-03', trancada: 'x', versao: 1 }); });
  expect(result.current.comAcesso.map(p => p.id)).toEqual([b.id]);
  expect(result.current.pedidos).toEqual([]);
  await act(async () => { await result.current.resetarTudo(); });
  expect(b.memoria.pessoas().find(p => p.id === 'colega-novo')).toMatchObject({ trancada: 'x', versao: 1 });
  await act(async () => { await result.current.devolver(result.current.tirados[0]); });
  expect(result.current.tirados).toEqual([]);
});

it('um outro login meu: sai só ele, e eu continuo com o cofre; recusar um pedido também fica valendo', async () => {
  const b = await banco();
  const outro = c.uidDoLogin(b.id) + '-casa';
  const par = await c.novoParDaPessoa();
  await b.memoria.registrarChave({ id: outro, nome: 'Ana Teste', publica: par.publica, criadaEm: '2026-01-02', trancada: await c.trancarPara(b.chave, par.publica), versao: 1 });
  await b.memoria.registrarChave({ id: 'caio-ap', nome: 'Caio Teste', publica: par.publica, criadaEm: '2026-01-02' });
  const { result } = renderHook(() => useCofre());
  await waitFor(() => expect(result.current.estado).toBe('aberto'));
  await act(async () => { await result.current.tirarAcesso(b.memoria.pessoas().find(p => p.id === outro)!); });
  expect(b.repo.tirados()).toMatchObject([{ alvo: outro, tirado: 'login' }]);
  expect(result.current.estado).toBe('aberto');
  await act(async () => { await result.current.recusar(result.current.pedidos[0]); });
  expect(b.repo.tirados()).toContainEqual(expect.objectContaining({ alvo: 'caio', tirado: 'pessoa' }));
  expect(result.current.pedidos).toEqual([]);
});

async function contaAberta() {
  const b = await banco();
  const grava = async (gov: c.SenhaGov, em: string) => b.memoria.salvar('gov-1', { tipo: 'gov', nivel: 'Prata', empresa: 'PESSOA INVENTADA', codigo: null, versao: 1,
    ...(await c.cifrar(b.chave, { gov })), temGov: true, temCertificado: false, atualizadoEm: em, atualizadoPor: 'Bia Teste' });
  await grava({ login: '00000000191', senha: 'antiga', obs: 'x' }, '1');
  const { result } = renderHook(() => useContasGov());
  await waitFor(() => expect(result.current.cofre.estado).toBe('aberto'));
  act(() => result.current.abrir('gov-1'));
  await waitFor(() => expect(result.current.conta?.senha).toBe('antiga'));
  const noBanco = async () => (await c.decifrar<c.SegredosDaEmpresa>(b.chave, b.memoria.itens().get('gov-1')!)).gov;
  return { b, grava, result, noBanco };
}

it('conta gov.br: salvar a observação não volta a senha que outra pessoa trocou, e a janela mostra a nova', async () => {
  const { b, grava, result, noBanco } = await contaAberta();
  act(() => result.current.setConta({ ...result.current.conta!, obs: 'ligar antes' }));
  await act(async () => { await grava({ login: '00000000191', senha: 'nova', obs: 'x' }, '2'); });
  await waitFor(() => expect(result.current.conta).toEqual({ login: '00000000191', senha: 'nova', obs: 'ligar antes' }));
  await act(async () => { await result.current.salvarConta(); });
  expect(await noBanco()).toEqual({ login: '00000000191', senha: 'nova', obs: 'ligar antes' });
  // continua na lista, com o nome e o nível
  expect(b.memoria.itens().get('gov-1')).toMatchObject({ tipo: 'gov', nivel: 'Prata', empresa: 'PESSOA INVENTADA', temGov: true });
  expect(result.current.contas).toHaveLength(1);
});

it('conta gov.br: a troca que ainda não chegou à tela também fica, e o CPF nunca muda', async () => {
  const { b, grava, result, noBanco } = await contaAberta();
  act(() => result.current.setConta({ login: '11111111111', senha: 'antiga', obs: 'só a observação' }));
  const mudarItem = b.repo.mudarItem;
  // a outra gravação entra entre o clique e a transação
  b.repo.mudarItem = async (id, f) => { await grava({ login: '00000000191', senha: 'nova', obs: 'x' }, '3'); await mudarItem(id, f); };
  await act(async () => { await result.current.salvarConta(); });
  expect(await noBanco()).toEqual({ login: '00000000191', senha: 'nova', obs: 'só a observação' });
});
