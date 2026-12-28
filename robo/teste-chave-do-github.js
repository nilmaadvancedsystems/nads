'use strict';
// Teste do robo/chave-do-github.js, sem rede. Rodar: node robo/teste-chave-do-github.js
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { iniciarChaveDoGithub, criarChave, acharPublica } = require('./chave-do-github');
const PUB = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAItesteteste nads-PC';
(async () => {
  assert.strictEqual(acharPublica('A parte pública:\r\n\r\n' + PUB + '\n\nPonha em https://...'), PUB);
  assert.strictEqual(acharPublica('erro'), '');
  let dado = null, le = false, ligou = 0;
  const db = { collection: c => { assert.strictEqual(c, 'robosGithub'); return { doc: id => { assert.strictEqual(id, 'pc-x'); return { set: async (x, o) => { dado = o && o.merge ? { ...dado, ...x } : x; } }; } }; } };
  const r = iniciarChaveDoGithub({ db, log: () => {}, computador: 'PC-X', esperaMs: null, chave: { publica: async () => PUB, ligar: async () => { ligou++; return le; } } });
  assert.strictEqual(await r.tique(), false);
  assert.deepStrictEqual([dado.publica, dado.ligada], [PUB, false]);
  assert.ok(!/PRIVATE/.test(JSON.stringify(dado)), 'só a parte pública vai para o banco');
  le = true;
  assert.strictEqual(await r.tique(), true);
  assert.deepStrictEqual([dado.publica, dado.ligada, ligou], [PUB, true, 2]);
  r.parar();
  // Linux: a chave que não lê não troca o endereço
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'chave-')).replace(/\\/g, '/');
  const feitos = [];
  let aceita = false;
  const c = criarChave({ raiz: '/x', windows: false, casa, computador: 'vm', rodar: async (exe, a) => {
    feitos.push(exe + ' ' + a.join(' '));
    if (exe === 'ssh-keygen') fs.writeFileSync(casa + '/.nads/github-leitura.pub', PUB + '\n');
    return { ok: a[0] === 'ls-remote' ? aceita : true, texto: '' };
  } });
  assert.strictEqual(await c.publica(), PUB);
  assert.strictEqual(await c.ligar(), false);
  assert.ok(!feitos.some(f => f.includes('set-url')), 'sem ler, nada muda');
  aceita = true;
  assert.strictEqual(await c.ligar(), true);
  assert.ok(feitos.some(f => f.includes('remote set-url origin git@github.com')));
  fs.rmSync(casa, { recursive: true });
  console.log('teste-chave-do-github: ok');
})().catch(e => { console.error(e); process.exit(1); });
