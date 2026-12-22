// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { podeBaixarOAplicativo } from './baixarAplicativo';

afterEach(() => vi.unstubAllGlobals());
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0', CELULAR = 'Mozilla/5.0 (Linux; Android 15) Mobile';

describe('Baixar o aplicativo', () => {
  it('aparece no navegador do Windows; no celular e dentro do aplicativo, não', () => {
    expect(podeBaixarOAplicativo(WINDOWS)).toBe(true);
    expect(podeBaixarOAplicativo(CELULAR)).toBe(false);
    vi.stubGlobal('nadszapApp', {});
    expect(podeBaixarOAplicativo(WINDOWS)).toBe(false);
  });
});
