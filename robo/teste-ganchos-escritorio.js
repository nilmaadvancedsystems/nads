// node robo/teste-ganchos-escritorio.js: atualizar e reiniciar o PC do escritório pela Central (ganchos-do-escritorio.js),
// com o git, a saída e o laço de mentira.
'use strict';
const { criarGanchosDoEscritorio } = require('./ganchos-do-escritorio');

let falhas = 0, total = 0;
const igual = (nome, obtido, esperado) => {
  total++;
  if (JSON.stringify(obtido) === JSON.stringify(esperado)) return;
  falhas++;
  console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado));
};
const esperar = ms => new Promise(r => setTimeout(r, ms));

function cenario({ laco = true, depois = 'bbb', pullFalha = '' } = {}) {
  const chamadas = [];
  const saidas = [];
  let head = 'aaa';
  const g = criarGanchosDoEscritorio({
    log: () => {},
    noLaco: () => laco,
    sair: c => saidas.push(c),
    rodarGit: async args => {
      chamadas.push(args.join(' '));
      if (args[0] === 'pull') { if (pullFalha) throw new Error(pullFalha); head = depois; return 'ok'; }
      return head;
    },
  });
  return { g, chamadas, saidas };
}

(async () => {
  {
    const { g, chamadas, saidas } = cenario();
    const r = await g.atualizar('escritorio', 'teste');
    igual('código novo: puxa e diz de onde para onde', [chamadas, /aaa → bbb/.test(r)], [['rev-parse --short HEAD', 'pull --ff-only', 'rev-parse --short HEAD'], true]);
    await esperar(2200);
    igual('e sai para o laço ligar de novo', saidas, [0]);
  }
  {
    const { g, saidas } = cenario({ depois: 'aaa' });
    const r = await g.atualizar('escritorio', 'teste');
    await esperar(2200);
    igual('nada novo: só avisa, não sai', [/Já estava/.test(r), saidas], [true, []]);
  }
  {
    const { g, saidas } = cenario({ pullFalha: 'error: Your local changes would be overwritten by merge' });
    let erro = '';
    try { await g.atualizar('escritorio', 'teste'); } catch (e) { erro = e.message; }
    igual('o pull que falha volta com o motivo e não sai', [/O git pull não deu: error: Your local changes/.test(erro), saidas], [true, []]);
  }
  {
    const { g, saidas } = cenario({ laco: false });
    let erro = '';
    try { await g.atualizar('escritorio', 'teste'); } catch (e) { erro = e.message; }
    try { g.reiniciar('teste'); } catch (e) { erro += ' | ' + e.message; }
    await esperar(2200);
    igual('fora do laço: recusa os dois (sair desligaria o robô)', [(erro.match(/não está rodando no laço/g) || []).length, saidas], [2, []]);
  }
  {
    const { g, saidas } = cenario();
    const r = g.reiniciar('teste');
    await esperar(2200);
    igual('reiniciar: sai e o laço liga de novo', [/o laço liga/.test(r), saidas], [true, [0]]);
  }
  console.log(falhas ? falhas + ' de ' + total + ' testes dos ganchos do escritório FALHARAM' : 'todos os ' + total + ' testes dos ganchos do escritório passaram');
  process.exit(falhas ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
