// As contas da fila, sem abrir janela: node testar.js
const assert = require('assert');
const { claroOuEscuro, lugarNaTela, Fila, enderecoNosso, externoSeguro, lerAviso, LEMBRAR_MS } = require('./fila');
let agora = 1000, mudou = 0;
const f = new Fila(() => mudou++, () => agora);
const a = (conversa, em, mais) => lerAviso({ conversa, nome: 'Cliente ' + conversa, em, ...mais });
assert.equal(lerAviso(null), null); assert.equal(lerAviso({ conversa: 'x' }), null);
assert.equal(a('x', 1, { foto: 'https://fora.com/a.png' }).foto, '', 'foto de fora não entra');
assert.equal(a('x', 1, { itens: ['1', '2', '3', '4', 5] }).itens.length, 3);
for (const [id, em] of [['a', 10], ['b', 20], ['c', 30], ['d', 40]]) f.mostrar(a(id, em));
assert.deepEqual(f.visiveis().map(x => x.conversa), ['c', 'b', 'a'], 'as 3 mais antigas, a mais antiga embaixo'); assert.equal(f.quantos(), 4);
f.mostrar(a('a', 99, { itens: ['nova'] }));
assert.equal(f.visiveis()[2].desde, 10, 'a mensagem nova não zera a espera'); assert.deepEqual(f.visiveis()[2].itens, ['nova']);
f.lembrar('a'); assert.ok(!f.visiveis().some(x => x.conversa === 'a')); assert.ok(f.tem('a'));
f.limpar(); assert.equal(f.quantos(), 0); assert.ok(f.tem('a'), 'abrir o nads não apaga o lembrete');
f.acordar(); assert.equal(f.quantos(), 0); agora += LEMBRAR_MS; f.acordar(); assert.equal(f.quantos(), 1);
f.soEstas([]); assert.equal(f.quantos(), 0, 'respondida em outro lugar sai'); assert.ok(mudou > 0);
const x = a('ia', 5); f.mostrar(x); const era = f.itens.get('ia'); f.tirar('ia'); f.devolver(era, 'fora do ar');
assert.equal(f.visiveis()[0].aviso, 'fora do ar'); f.mostrar(a('ia', 6)); f.devolver(era, 'velho'); assert.equal(f.visiveis()[0].aviso, '', 'o que chegou depois ganha');
const S = 'https://nads.nilmacontabilidade.com';
assert.ok(enderecoNosso(S + '/tarefas', S)); assert.ok(!enderecoNosso('https://nads.nilmacontabilidade.com.fora.com/', S)); assert.ok(!enderecoNosso('lixo', S));
assert.ok(externoSeguro('https://wa.me')); assert.ok(!externoSeguro('file:///C:/x.exe')); assert.ok(!externoSeguro('ms-settings:x'));
assert.deepEqual(['rgb(17, 17, 20)', '#ffffff', 'url(x)'].map(claroOuEscuro), ['escuro', 'claro', '']);
const tela = [{ x: 0, y: 0, width: 1920, height: 1040 }], l = { x: 100, y: 50, width: 900, height: 700 };
assert.deepEqual(lugarNaTela(l, tela), { ...l, maximizada: false }); assert.deepEqual(lugarNaTela({ ...l, x: 2500 }, tela), {}, 'monitor que saiu'); assert.deepEqual(lugarNaTela(null, tela), {});
// a atualização: só instala sozinha escondida há meia hora e sem cartão; o recado vale uma vez
const { ligarAtualizacao, podeInstalar, voltarEscondido, ESCONDIDA_HA_MS } = require('./atualizar');
const livre = { pronta: '1.0.0', visivel: false, cartoes: 0, escondidaHa: ESCONDIDA_HA_MS };
assert.ok(podeInstalar(livre));
for (const x of [{ pronta: '' }, { visivel: true }, { cartoes: 1 }, { escondidaHa: 1000 }]) assert.ok(!podeInstalar({ ...livre, ...x }));
const pastaT = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'nads-app-'));
const ouve = {}, feitos = [], falso = { on: (e, f) => { ouve[e] = f; }, checkForUpdates: async () => feitos.push('procurou'), quitAndInstall: (...q) => feitos.push(q) };
const at = ligarAtualizacao({ atualizador: falso, pasta: pastaT, ocioso: () => ({ ...livre, visivel: true }), mudou: v => feitos.push(v), saindo: () => feitos.push('saindo') });
at.instalar(true); assert.deepEqual(feitos, [], 'sem versão nova pronta, nada');
ouve.error(new Error('sem internet')); ouve['update-downloaded']({ version: '9.9.9' }); at.instalar(true); at.instalar(true);
assert.deepEqual(feitos, ['9.9.9', 'saindo', [true, true]]);
assert.ok(voltarEscondido(pastaT)); assert.ok(!voltarEscondido(pastaT), 'o recado vale uma vez');
console.log('todos os testes do aplicativo passaram');
process.exit(0);   // os relógios da atualização ficam ligados
