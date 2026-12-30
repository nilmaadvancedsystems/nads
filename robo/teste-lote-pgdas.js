// Teste do lote dos extratos do PGDAS-D que ficou no meio quando o robô parou. Rode antes de publicar:  node teste-lote-pgdas.js
// Não acessa o banco nem manda e-mail: um banco em memória. As dependências de fora que faltarem viram um módulo vazio só aqui.
const Module = require('module');
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const G = require('./lote-pgdas');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}

const passos = [];
const lotes = new Map([
  ['preso', { status: 'disparando', criadoEm: '2026-12-30T10:00:00.000Z', resultados: { '58_2026-11': { status: 'enviado' } } }],
  ['feito', { status: 'disparado', criadoEm: '2026-12-30T09:00:00.000Z' }],
]);
const foto = id => ({ id, get: k => lotes.get(id)[k], data: () => lotes.get(id), ref: { id, update: async d => { passos.push('update ' + id); Object.assign(lotes.get(id), d); } } });
const consulta = valores => ({
  get: async () => ({ docs: [...lotes.keys()].filter(id => valores.includes(lotes.get(id).status)).map(foto) }),
  onSnapshot: f => { passos.push('ouvinte'); f({ docs: [] }); return () => {}; },
});
const db = { collection: nome => ({ where: (campo, _, valores) => (igual('a coleção e o campo da fila', [nome, campo], ['lotesPgdas', 'status']), consulta(valores)) }) };
let enviados = 0;

G.iniciarLotePgdas(db, { log: () => {}, enviar: async () => { enviados++; } });
setTimeout(() => {
  const preso = lotes.get('preso');
  igual('o disparo interrompido vira erro, com o que fazer', [preso.status, /reiniciou no meio do disparo; confira .*antes de mandar de novo/.test(preso.erro || '')], ['erro', true]);
  igual('quem já recebeu continua na lista', preso.resultados, { '58_2026-11': { status: 'enviado' } });
  igual('o ouvinte só liga depois da recuperação', passos, ['update preso', 'ouvinte']);
  igual('nada é mandado de novo sozinho', enviados, 0);
  igual('o lote terminado não muda', lotes.get('feito').status, 'disparado');
  console.log(falhas ? falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
  process.exit(falhas ? 1 : 0);
}, 200);
