#!/usr/bin/env node
// O CNPJ, o CPF e a chave de acesso no robô (28/12/2026: o CNPJ com letras). O robô é CommonJS e usa a mesma regra do nads
// (packages/core/src/formatos/documento.ts), sem cópia à mão. Sai em robo/gerado/documento.js, que vai para o repositório.
//
//   node scripts/robo-documento.mjs              gera de novo
//   node scripts/robo-documento.mjs --conferir   só confere (o npm run verificar chama): falha se o gerado ficou velho
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = path.join(raiz, 'robo', 'gerado', 'documento.js');
const ENTRADA = path.join(raiz, 'packages/core/src/formatos/documento.ts');

const AVISO = [
  '// GERADO — NÃO EDITE. Feito por scripts/robo-documento.mjs a partir de packages/core/src/formatos/documento.ts.',
  '// Mudou a fonte? Rode `node scripts/robo-documento.mjs` e commite este arquivo junto.',
  '',
].join('\n');

async function gerar() {
  const pacote = await rolldown({
    input: ENTRADA,
    platform: 'browser',
    logLevel: 'warn',
  });
  const { output } = await pacote.generate({ format: 'cjs', codeSplitting: false, minify: false, comments: false });
  await pacote.close();
  if (output.length !== 1) throw new Error('o pacote saiu em ' + output.length + ' arquivos (esperava 1)');
  return AVISO + output[0].code.replace(/\r\n/g, '\n');
}

const conteudo = await gerar();
if (process.argv.includes('--conferir')) {
  let atual = '';
  try { atual = readFileSync(SAIDA, 'utf8').replace(/\r\n/g, '\n'); } catch { /* não existe: velho */ }
  if (atual !== conteudo) {
    console.error('robo/gerado/documento.js está velho em relação ao core: rode `node scripts/robo-documento.mjs` e commite.');
    process.exit(1);
  }
  console.log('robo/gerado/documento.js em dia.');
} else {
  mkdirSync(path.dirname(SAIDA), { recursive: true });
  writeFileSync(SAIDA, conteudo);
  console.log('robo/gerado/documento.js gerado (' + Math.round(conteudo.length / 1024) + ' KB).');
}
