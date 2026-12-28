import { describe, expect, it } from 'vitest';
import { logoFicaSolta } from './logoSolta';

/** 100 pontos: os primeiros pintados, o resto transparente */
const imagem = (pintados: number) => Array.from({ length: 100 }, (_, i) => [20, 48, 13, i < pintados ? 255 : 0]).flat();

describe('a logo sem o quadrado branco atrás', () => {
  it('a que enche a própria forma, com os cantos recortados, fica solta', () => expect(logoFicaSolta(imagem(90))).toBe(true));
  it('só letras no transparente seguem no fundo branco (a preta sumiria no tema escuro)', () => expect(logoFicaSolta(imagem(25))).toBe(false));
  it('a foto sem transparência fica como era', () => expect(logoFicaSolta(imagem(100))).toBe(false));
  it('sem pontos, fica como era', () => expect(logoFicaSolta([])).toBe(false));
});
