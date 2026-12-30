import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { esquecerFotosDoPerfil, guardarFotoDoPerfil, lerFotoDoPerfil } from './fotoDoPerfil';
import { esquecerAsDaConta } from './perfis';

describe('a foto do perfil', () => {
  const guardado = new Map<string, string>();
  beforeEach(() => {
    guardado.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => { guardado.set(k, v); } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('uma por empresa: pôr, trocar e tirar uma não mexe na outra', () => {
    guardarFotoDoPerfil('a', 'AAA'); guardarFotoDoPerfil('b', 'BBB'); guardarFotoDoPerfil('a', 'CCC');
    expect([lerFotoDoPerfil('a'), lerFotoDoPerfil('b')]).toEqual(['CCC', 'BBB']);
    guardarFotoDoPerfil('a', null);
    expect([lerFotoDoPerfil('a'), lerFotoDoPerfil('b')]).toEqual([null, 'BBB']);
  });

  it('no Sair, a foto das empresas da conta sai do aparelho', () => {
    guardarFotoDoPerfil('a', 'AAA'); guardarFotoDoPerfil('b', 'BBB');
    esquecerAsDaConta(['a']);
    expect([lerFotoDoPerfil('a'), lerFotoDoPerfil('b')]).toEqual([null, 'BBB']);
    esquecerFotosDoPerfil(['x']);
    expect(lerFotoDoPerfil('b')).toBe('BBB');
  });

  it('guardado estragado ou navegador sem armazenamento: sem foto, e avisa que não guardou', () => {
    guardado.set('nads-area-cliente|fotos', '[1');
    expect(lerFotoDoPerfil('a')).toBeNull();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('cheio'); } });
    expect(guardarFotoDoPerfil('a', 'AAA')).toBe(false);
  });
});
