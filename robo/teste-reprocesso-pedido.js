// O pedido de reprocesso dos NÃO IDENTIFICADOS que falha, ou que chega com o G: ainda montando, não é dado como feito. Pastas
// temporárias e um processo de mentira no lugar do reprocessar-ni.js. Rode: node robo/teste-reprocesso-pedido.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { EventEmitter } = require('events');
const RP = require('./reprocesso-pedido');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reprocesso-pedido-'));
try {
  const controle = path.join(tmp, 'controle'), origem = path.join(tmp, 'origem'), ni = path.join(origem, 'NÃO IDENTIFICADOS');
  fs.mkdirSync(controle); fs.mkdirSync(origem);
  const arq = ext => path.join(controle, 'reprocessar-ni.' + ext), tem = ext => fs.existsSync(arq(ext)), ler = ext => fs.readFileSync(arq(ext), 'utf8').split('\n');
  const processos = [], erros = [];
  const { olhar } = RP.iniciar({ controle, origem, log: () => {}, painel: { erro: (...a) => erros.push(a) }, abrir: (exe, args) => { const p = new EventEmitter(); p.pid = 1; p.args = args; processos.push(p); return p; } });

  // o G: sem a pasta, e a pasta ainda vazia: espera
  fs.writeFileSync(arq('pedido'), 'TESTE,*\n');
  olhar(); fs.mkdirSync(ni); olhar();
  assert.deepStrictEqual([processos.length, tem('pedido'), tem('feito')], [0, true, false], 'começou sem o G:');
  fs.writeFileSync(path.join(ni, 'a.txt'), 'x');

  // falhou: o filtro volta, junto do que chegou no meio; na terceira desiste e avisa
  olhar(); assert.strictEqual(processos.length, 1);
  fs.writeFileSync(arq('pedido'), 'OUTRO\n');
  processos[0].emit('exit', 1);
  assert.deepStrictEqual([ler('pedido').slice(0, 2), tem('rodando'), tem('feito')], [['TESTE,*,OUTRO', 'tentativa 1'], false, false]);
  olhar(); processos[1].emit('error', new Error('não abriu')); processos[1].emit('exit', null);
  assert.deepStrictEqual([ler('pedido').slice(0, 2), tem('rodando'), erros.length], [['TESTE,*,OUTRO', 'tentativa 2'], false, 0]);
  olhar(); processos[2].emit('exit', 1); olhar();
  assert.deepStrictEqual([processos.length, tem('pedido'), tem('falhou'), tem('feito'), erros.length], [3, false, true, false, 1]);

  // deu certo; o pedido vazio (todos) que falha volta como todos, sem ligar o último recurso
  fs.writeFileSync(arq('pedido'), ''); olhar(); processos[3].emit('exit', 1);
  assert.deepStrictEqual(ler('pedido').slice(0, 2), ['.', 'tentativa 1']);
  olhar(); assert.ok(!processos[4].args.includes('--ultimo-recurso'));
  processos[4].emit('exit', 0);
  assert.deepStrictEqual([tem('feito'), tem('pedido'), tem('rodando')], [true, false, false]);

  // o reprocessar-ni.js que não consegue ler a pasta sai com erro
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'reprocessar-ni.js'), '--origem', path.join(tmp, 'nada'), '--saida', path.join(tmp, 'saida')], { encoding: 'utf8', windowsHide: true });
  assert.strictEqual(r.status, 3, r.stdout + r.stderr);
  console.log('ok: espera o G:, tenta de novo até 3 vezes e só o que terminou vira feito');
} catch (e) { console.error(e); process.exitCode = 1; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit();
