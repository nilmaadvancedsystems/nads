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

// 22/12/2026: "main.main:has(.lt) .content > *:first-child" e ".drive-navegador[style] > *" refaziam os 8 mil elementos da página a
// cada troca de aba com a lista do DP aberta (0,2 s). O fim do seletor precisa de um nome (classe, id ou etiqueta).
const semNome = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '').split(/[{};]/).flatMap(s => s.split(/,(?![^(]*\))/)).map(s => s.trim())
  .filter(s => /(:has\(|\[style\b)/.test(s) && /[\s>+~](\*|:(first|last|nth|only|empty)[\w-]*(\([^)]*\))?)(:[\w-]+(\([^)]*\))?)*$/.test(s));
it('nenhuma regra com :has() ou [style] que termina em "*" ou só em pseudoclasse', () => {
  expect(semNome('main.main:has(.lt) .content > *:first-child{} .drive-navegador[style] > *{} .a:has(.b) .c{}')).toHaveLength(2);
  expect([path.join(raiz, 'packages/ui/src'), path.join(raiz, 'apps/web/src')].flatMap(csss).flatMap(a => semNome(fs.readFileSync(a, 'utf8')))).toEqual([]);
});
