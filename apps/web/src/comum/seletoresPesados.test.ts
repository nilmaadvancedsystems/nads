// Os seletores de CSS que congelaram o nads em todos os PCs (08 a 10/12/2026). Cada um fazia o navegador refazer a página
// inteira a cada mudança: com a tela parada ia quase todo o processador, e abrir o LCDPR levava 11 segundos.
import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const raiz = path.resolve(import.meta.dirname, '../../../..');
const csss = (pasta: string): string[] => fs.readdirSync(pasta, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? (e.name === 'node_modules' ? [] : csss(path.join(pasta, e.name))) : e.name.endsWith('.css') ? [path.join(pasta, e.name)] : []);
const seletores = [path.join(raiz, 'packages/ui/src'), path.join(raiz, 'apps/web/src')].flatMap(csss).flatMap(arquivo =>
  fs.readFileSync(arquivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split(/[{};]/).filter(s => s.includes(':has(')).map(s => path.basename(arquivo) + ': ' + s.trim()));

it('nenhum [style…] dentro de :has() na página inteira (html, body, :root)', () => {
  expect(seletores.filter(s => /: (html|body|:root)[^ ]*:has\([^{]*\[style/.test(s))).toEqual([]);
});

it('nenhum :has() que termina em qualquer elemento ("> *", " *", "> :has(...)")', () => {
  expect(seletores.filter(s => s.split(',').some(p => /:has\([^()]*\)\s*(>\s*)?(\*|:has\([^()]*\))\s*$/.test(p)))).toEqual([]);
});
