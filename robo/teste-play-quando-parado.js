const assert = require('assert');
const { criarPlayQuandoParado, VALE_MS } = require('./play-quando-parado');
(async () => {
  let t = 1e9, pausado = true, semMexer = 0, plays = 0;
  const p = criarPlayQuandoParado({ msSemGente: async () => semMexer, estaPausado: () => pausado, continuar: () => { plays++; pausado = false; }, agora: () => t });
  semMexer = 9e9; assert.equal(await p.olhar(), false);              // ninguém pediu o play: a pausa dele fica
  p.pedir(); t += 30e3; assert.equal(await p.olhar(), false);        // pediu há 30 s
  t += 31e3; semMexer = 20e3; assert.equal(await p.olhar(), false);  // mexeu há 20 s
  semMexer = 61e3; assert.equal(await p.olhar(), true); assert.equal(plays, 1);
  pausado = true; assert.equal(await p.olhar(), false);              // um pedido vale um play só
  p.pedir(); t += 61e3; p.desfazer(); assert.equal(await p.olhar(), false);   // pausou de novo: desfaz
  p.pedir(); t += VALE_MS + 1; assert.equal(await p.olhar(), false); assert.equal(p.pedido(), false);   // venceu
  p.pedir(); pausado = false; t += 61e3; assert.equal(await p.olhar(), false); assert.equal(plays, 1);  // ele mesmo deu play
  console.log('play-quando-parado: ok');
})();
