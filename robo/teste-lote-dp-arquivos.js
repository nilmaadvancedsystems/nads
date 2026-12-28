// O registro do envio do lote do DP leva os ids do Drive do que foi (28/12/2026): vazio, a tela contava a pasta toda como
// enviada. node robo/teste-lote-dp-arquivos.js. Não acessa o banco: a dependência de fora que faltar vira um módulo vazio
// só aqui, porque a função não a usa.
const Module = require('module');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const { noDriveDoRegistro } = require('./lote-dp');

assert.deepStrictEqual(noDriveDoRegistro([{ id: 'a' }, { nome: 'x', erro: 'falhou' }, { id: '' }, { id: 'b' }]), { arquivosDoLote: ['a', 'b'], salvosNoDrive: 2 });
assert.deepStrictEqual(noDriveDoRegistro([{ erro: 'falhou' }]), { arquivosDoLote: [], salvosNoDrive: 0 });
// o disparo anota os ids no registro depois de salvar no Drive
const t = fs.readFileSync(path.join(__dirname, 'lote-dp.js'), 'utf8');
assert.ok(t.indexOf('registro.update(noDriveDoRegistro(salvos))') > t.indexOf('DA.salvarArquivoComId('));
console.log('ok: o registro do lote leva os ids do Drive');
