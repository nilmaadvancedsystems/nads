// O que reinicia o robô do PC (22/12/2026, o Vitor: "por que a publicação do nads prejudica o robô que tá mexendo no meu PC?",
// "tem nada a ver", "não precisa atrapalhar o robô de lá"). Antes, qualquer arquivo de robo/ reiniciava: a mudança na Sona (o
// WhatsApp, que roda na nuvem) cortou 3 lotes da importação da 309. Agora só o que este robô usa:
//   - .js: os que ele chama, direto ou por outro, lidos do disco. Dos arquivos do Alterdata contam também os carregados só na
//     hora do uso (o require dentro de uma função); dos outros, só os do começo do arquivo (senão o aviso de falha, que tem
//     um require do WhatsApp lá dentro, traria a Sona de volta);
//   - o resto de robo/ (os .py das telas, os .cmd, as dependências): reinicia, na dúvida;
//   - nunca: teste, documentação e o que é das outras máquinas.
'use strict';
const fs = require('fs');
const path = require('path');
const { importa } = require('./atualizar-robo');

const RAIZ = path.dirname(__dirname);
const CHAMADA = /require\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g;
const DO_ALTERDATA = /^robo\/(alterdata[\w-]*|painel-do-robo|pausa-[\w-]+|play-quando-parado|conferir-rescisao)\.js$/;

/** Os arquivos do projeto que `entrada` chama, e os que eles chamam (relativos à raiz, com barras normais). */
function usados(entrada, raiz = RAIZ) {
  const achados = new Set();
  const fila = [path.join(raiz, entrada)];
  while (fila.length) {
    const arq = fila.pop();
    const rel = path.relative(raiz, arq).split(path.sep).join('/');
    if (achados.has(rel)) continue;
    let texto;
    try { texto = fs.readFileSync(arq, 'utf8'); } catch (e) { continue; }
    achados.add(rel);
    if (!arq.endsWith('.js')) continue;
    // o require de dentro de uma função vem recuado; o do começo do arquivo, não
    if (!DO_ALTERDATA.test(rel)) texto = texto.split('\n').filter(l => /^\S/.test(l)).join('\n');
    for (const [, , pedido] of texto.matchAll(CHAMADA)) {
      const alvo = path.resolve(path.dirname(arq), pedido);
      const certo = [alvo, alvo + '.js', alvo + '.json', path.join(alvo, 'index.js')].find(c => { try { return fs.statSync(c).isFile(); } catch (e) { return false; } });
      if (certo) fila.push(certo);
    }
  }
  return achados;
}

/** Dos arquivos que mudaram, os que são deste robô. */
function mudouParaMim(arquivos, meus) {
  return arquivos.filter(f => {
    if (meus.has(f)) return true;
    if (!f.startsWith('robo/') || f.startsWith('robo/provas-sona/') || f.endsWith('.js')) return false;
    return importa(f, null);
  });
}

module.exports = { usados, mudouParaMim };
