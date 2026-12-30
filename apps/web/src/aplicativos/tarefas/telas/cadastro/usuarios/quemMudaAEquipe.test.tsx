// @vitest-environment jsdom
// Cadastro › Usuários: criar conta e link, cargo, papéis e ativo são do Diretor e do Dono, como a regra do banco; o admin comum
// continua mudando o resto.
import { act, cleanup, renderHook } from '@testing-library/react';
import { usuarios } from '@nads/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useNovoUsuario } from './useNovoUsuario';
import { useUsuariosDoNads } from './useUsuariosDoNads';

const m = vi.hoisted(() => ({ operador: null as unknown, repo: null as unknown, retorno: { toast: vi.fn(), modal: async () => true } }));
vi.mock('@nads/ui', () => ({ useRetorno: () => m.retorno }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: m.operador }) }));
vi.mock('../../../dados/repo', () => ({ useAcesso: () => m.repo }));
vi.mock('../../../../../comum/novidades', () => ({ useNovidade: () => false, novidadeLigada: () => false }));

const pessoa = usuarios.lerUsuario('u2', { nome: 'Bia', sobrenome: 'Teste', email: 'bia@exemplo.com', roles: ['staff', 'fiscal'], departamento: 'fiscal', nivel: 'junior', ativo: true });
const acoes = { salvarCargo: vi.fn(async () => undefined), salvarPapeis: vi.fn(async () => undefined), ativar: vi.fn(async () => undefined), criarConviteDeSenha: vi.fn(async () => 'a'.repeat(32)),
  criarConta: vi.fn(async () => ''), criarConviteDeCadastro: vi.fn(async () => 'b'.repeat(32)), salvarSexo: vi.fn(async () => undefined) };
const equipe = { carregada: true, lista: [pessoa] };
beforeEach(() => {
  Object.values(acoes).forEach(f => f.mockClear());
  m.repo = { ...acoes, exemplos: false, equipe: () => equipe, sessoes: () => [], ouvirPresencas: () => () => undefined, presencas: () => ({}), ouvirStatus: () => () => undefined, status: () => ({}) };
});
afterEach(() => cleanup());

async function mudarTudo() {
  const lista = renderHook(() => useUsuariosDoNads()).result;
  const novo = renderHook(() => useNovoUsuario()).result;
  act(() => { novo.current.setNome('Caio'); novo.current.setSobrenome('Teste'); novo.current.setSenha('segredo1'); novo.current.setDepartamento('fiscal'); novo.current.setNivel('junior'); });
  await act(async () => {
    await lista.current.mudarCargo(pessoa, 'contabil', 'junior');
    await lista.current.alternarPapel(pessoa, 'office_boy');
    await lista.current.ativar(pessoa);
    await lista.current.gerarLinkDeSenha(pessoa);
    await lista.current.mudarSexo(pessoa, 'feminino');
    await novo.current.criar();
    await novo.current.gerarLink();
  });
  return lista.current;
}
const { salvarSexo, ...daEquipe } = acoes;

it('o admin que não é Diretor vê tudo e muda o sexo, mas não chega ao banco com o que ele nega', async () => {
  m.operador = { nome: 'Ana', admin: true, nivel: 'senior', departamento: 'fiscal' };
  const vm = await mudarTudo();
  expect([vm.admin, vm.mudaEquipe]).toEqual([true, false]);
  for (const f of Object.values(daEquipe)) expect(f).not.toHaveBeenCalled();
  expect(salvarSexo).toHaveBeenCalledTimes(1);
  expect(m.retorno.toast).toHaveBeenCalledWith('Só o Diretor ou o Dono muda a equipe.');
});

it('o Diretor muda tudo', async () => {
  m.operador = { nome: 'Ana', admin: true, nivel: 'diretor', departamento: 'fiscal' };
  expect((await mudarTudo()).mudaEquipe).toBe(true);
  for (const f of Object.values(acoes)) expect(f).toHaveBeenCalledTimes(1);
});
