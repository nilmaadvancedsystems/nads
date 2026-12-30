// O raio-X a pedido (perfil.js): só grava quando pedem, e o arquivo é um perfil de verdade. Uso: node teste-perfil.js
const fs = require('fs'), os = require('os'), path = require('path');
const pausa = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-')), log = [];
  const parar = require('./perfil').iniciar({ pasta, log: m => log.push(m), ms: 100, aCadaMs: 20 });
  await pausa(120);
  const antes = fs.readdirSync(pasta).length;
  fs.writeFileSync(path.join(pasta, 'perfil.pedido'), '');
  for (let i = 0; i < 100 && !log.length; i++) await pausa(50);
  parar();
  const l = fs.readdirSync(pasta), p = l.length === 1 && JSON.parse(fs.readFileSync(path.join(pasta, l[0]), 'utf8'));
  fs.rmSync(pasta, { recursive: true, force: true });
  const ok = antes === 0 && !!p && Array.isArray(p.nodes) && p.nodes.length > 0;
  console.log(ok ? 'todos os 1 passaram (raio-X)' : 'FALHOU: ' + JSON.stringify({ antes, l, log }));
  process.exit(ok ? 0 : 1);
})();
