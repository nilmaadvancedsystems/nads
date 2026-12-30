// O robô do Alterdata no PC não sai duas vezes pelo mesmo código novo (30/12/2026). Uso: node teste-alterdata-atualizar-pc.js
const fs = require('fs'), os = require('os'), path = require('path');
const { criarAtualizacaoDoPc } = require('./alterdata-atualizar-pc');
let falhas = 0, n = 0;
const igual = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + m + '\n  obtido ' + JSON.stringify(a) + '\n  esperado ' + JSON.stringify(b)); } };
const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40);
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atualizar-pc-')), arquivo = path.join(d, 'saiu.json');
  // o git de mentira: a pasta (local), o GitHub (remoto) e o que mudou entre os dois
  const g = { local: A, remoto: A, fetch: true, mudou: 'robo/alterdata.js', doRobo: null };
  let agora = Date.parse('2026-12-30T18:00:00Z');
  const git = async args => {
    if (args[0] === 'fetch') return g.fetch ? '' : null;
    if (args[0] === 'rev-parse') return args[1] === 'HEAD' ? g.local : g.remoto;
    if (args[0] === 'log') return g.doRobo || g.remoto;   // doRobo: o último commit que mexeu neste robô, quando não é a ponta
    return (args[2] === 'HEAD' ? g.local : args[2]) === g.remoto ? '' : g.mudou;
  };
  const ligar = async (mais = {}) => {
    const linhas = [], saidas = [];
    const r = criarAtualizacaoDoPc({ git, arquivo, meus: a => a.filter(f => f !== 'robo/whatsapp.js'), sair: m => saidas.push(m), log: x => linhas.push(x), agoraMs: () => agora, ...mais });
    await new Promise(ok => setImmediate(ok));
    return { olhar: r.olhar, linhas, saidas };
  };

  let r = await ligar();
  igual('em dia: não sai', await r.olhar(), false);
  g.remoto = B;
  igual('chegou código novo: sai', [await r.olhar(), r.saidas.length], [true, 1]);

  // o git pull falhou: ligou de novo no mesmo código
  r = await ligar();
  igual('ligou de novo sem código novo: não sai de novo', [await r.olhar(), await r.olhar(), await r.olhar(), r.saidas.length], [false, false, false, 0]);
  igual('e diz isso numa linha só', r.linhas.filter(x => x.startsWith('já saí pelo código')).length, 1);
  r = await ligar();
  igual('na terceira ligada também não', [await r.olhar(), r.saidas.length], [false, 0]);

  // a pasta presa e um envio só do site: a ponta do ramo anda, o último commit deste robô não
  g.doRobo = B; g.remoto = 'd'.repeat(40);
  igual('envio que não é deste robô, com a pasta presa: não sai', [await r.olhar(), r.saidas.length], [false, 0]);
  // a anotação vence em 2 h: o pull pode ter falhado só naquela hora
  agora += 119 * 60 * 1000;
  igual('antes das 2 h: fica', await r.olhar(), false);
  agora += 2 * 60 * 1000;
  igual('passadas as 2 h: tenta de novo, uma vez', [await r.olhar(), await r.olhar(), r.saidas.length], [true, false, 1]);
  agora -= 24 * 60 * 60 * 1000;
  igual('anotação no futuro (o relógio mudou): vale como vencida', await r.olhar(), true);
  g.doRobo = null;

  g.remoto = C;
  r = await ligar();
  igual('outro commit: sai uma vez', [await r.olhar(), r.saidas.length], [true, 1]);
  r = await ligar();
  igual('e por ele também só uma vez', await r.olhar(), false);

  g.local = C;
  igual('alguém arrumou a pasta com o robô ligado no código velho: sai para carregar', await r.olhar(), true);
  r = await ligar();
  igual('ligou no código novo: fica', [await r.olhar(), r.saidas.length], [false, 0]);

  g.remoto = B; g.mudou = 'robo/whatsapp.js';
  igual('o que é de outro robô não tira', await r.olhar(), false);
  g.mudou = 'robo/alterdata.js'; g.fetch = false;
  igual('sem internet: não sai', await r.olhar(), false);
  g.fetch = true;
  igual('pausado no meio de um pedido: espera', await (await ligar({ podeOlhar: () => false })).olhar(), false);
  fs.unlinkSync(arquivo);
  r = await ligar();
  igual('duas olhadas ao mesmo tempo: uma saída só', [await Promise.all([r.olhar(), r.olhar()]), r.saidas.length], [[true, false], 1]);
  igual('e sem dizer que o pull falhou', r.linhas.filter(x => x.startsWith('já saí pelo código')).length, 0);
  fs.unlinkSync(arquivo);
  let olhadas = 0;
  r = await ligar({ podeOlhar: () => ++olhadas === 1 });
  igual('pausaram enquanto o git respondia: não sai nem anota', [await r.olhar(), r.saidas.length, fs.existsSync(arquivo)], [false, 0, false]);
  r = await ligar({ arquivo: d });
  igual('sem conseguir anotar a saída: não sai (senão voltava ao círculo)', [await r.olhar(), r.saidas.length], [false, 0]);

  fs.rmSync(d, { recursive: true, force: true });
  console.log(falhas ? falhas + ' FALHA(S) em ' + n : 'todos os ' + n + ' passaram (atualização do robô no PC)');
  process.exit(falhas ? 1 : 0);
})();
