// @vitest-environment jsdom
// A tela de senha do link e a hora da parada (revisão de 24/12/2026): a hora é anotada ANTES do pedido, porque o banco avisa a
// conta no meio do entrar e o relógio da parada lê a hora nesse instante. Se a entrada falha, a aba fica com a hora que tinha.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { anotarQueMexeu, esquecerQueMexeu, marcarSoNestaVisita, mexeuEm, paradaDesde } from '../dados/visita';
import { useEntrarComSenha } from './useEntrarComSenha';

const { entrar } = vi.hoisted(() => ({ entrar: vi.fn() }));
vi.mock('../dados/repo', () => ({ repoAreaCliente: { entrar, criarSenha: vi.fn() } }));

const HORA_ANTIGA = 1_700_000_000_000;   // novembro de 2023: bem antes de qualquer "agora"

beforeEach(() => { sessionStorage.clear(); entrar.mockReset(); });
afterEach(() => { cleanup(); });

async function entrarCom(aoEntrar: () => void) {
  const { result } = renderHook(() => useEntrarComSenha('T', aoEntrar));
  act(() => { result.current.mudarEmail('ana@exemplo.com'); result.current.mudarSenha('padaria2026'); });
  await act(async () => { result.current.entrar(); await new Promise(pronto => setTimeout(pronto, 0)); });
  return result;
}

/** A aba de quem entrou sem "Continuar conectado" e clicou em Sair: a marca fica, a hora some. */
function abaQueSaiu() { marcarSoNestaVisita(true); esquecerQueMexeu(); }

it('a hora já está anotada quando o pedido sai (a conta chega no meio do entrar)', async () => {
  abaQueSaiu();
  expect(paradaDesde()).toBe(0);
  let durante = 0; let naVolta = 0; let voltou = false;
  entrar.mockImplementation(() => { durante = paradaDesde(); return Promise.resolve(); });
  await entrarCom(() => { voltou = true; naVolta = paradaDesde(); });
  expect(entrar).toHaveBeenCalledWith('T', 'ana@exemplo.com', 'padaria2026');
  expect(durante).toBeGreaterThan(HORA_ANTIGA);
  expect(voltou).toBe(true);
  expect(naVolta).toBe(durante);
});

it('uma hora velha esquecida na aba não vale para a entrada nova', async () => {
  abaQueSaiu();
  anotarQueMexeu(HORA_ANTIGA);
  let durante = 0;
  entrar.mockImplementation(() => { durante = paradaDesde(); return Promise.resolve(); });
  await entrarCom(() => {});
  expect(durante).toBeGreaterThan(HORA_ANTIGA);
});

it('não entrou: a aba fica sem hora, ou com a hora que tinha', async () => {
  abaQueSaiu();
  entrar.mockRejectedValue(new Error('E-mail ou senha não conferem.'));
  const semHora = await entrarCom(() => { throw new Error('não era para chamar'); });
  expect(semHora.current.erro).toBe('E-mail ou senha não conferem.');
  expect(mexeuEm()).toBeFalsy();
  expect(paradaDesde()).toBe(0);

  anotarQueMexeu(HORA_ANTIGA);
  await entrarCom(() => { throw new Error('não era para chamar'); });
  expect(mexeuEm()).toBe(HORA_ANTIGA);
});

it('a Área espera a entrada terminar: segura antes do pedido e só solta se a senha não passou', async () => {
  const segurar = vi.fn();
  let nahora: unknown[] = [];
  const montar = () => renderHook(() => useEntrarComSenha('T', () => { segurar('entrou'); }, segurar)).result;
  const tentar = async (r: ReturnType<typeof montar>) => {
    act(() => { r.current.mudarEmail('ana@exemplo.com'); r.current.mudarSenha('padaria2026'); });
    await act(async () => { r.current.entrar(); await new Promise(pronto => setTimeout(pronto, 0)); });
  };
  entrar.mockImplementation(() => { nahora = segurar.mock.calls.flat(); return Promise.resolve(); });
  await tentar(montar());
  expect(nahora).toEqual([true]);
  // deu certo: quem solta é o aoEntrar, junto com a troca de tela
  expect(segurar.mock.calls.flat()).toEqual([true, 'entrou']);

  segurar.mockClear();
  entrar.mockRejectedValue(new Error('E-mail ou senha não conferem.'));
  const errou = montar();
  await tentar(errou);
  expect(segurar.mock.calls.flat()).toEqual([true, false]);
  expect(errou.current.fase).toBe('parada');
});
