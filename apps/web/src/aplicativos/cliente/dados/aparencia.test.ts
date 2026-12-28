// @vitest-environment jsdom
// a Área sem o tema de Natal (23/12/2026)
import { describe, expect, it } from 'vitest';
import { semNatal } from './aparencia';

describe('a Área sem o tema de Natal', () => {
  it('fechar a tela de entrar não traz o Natal de volta para dentro da Área; fechar a Área traz (o nads da equipe)', () => {
    const c = document.documentElement.classList;
    c.add('natal');
    const entrar = semNatal(), area = semNatal();
    expect(c.contains('natal')).toBe(false);
    entrar();
    expect(c.contains('natal')).toBe(false);
    area();
    expect(c.contains('natal')).toBe(true);
  });
});
