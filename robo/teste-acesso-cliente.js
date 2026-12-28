'use strict';
// Teste do robo/acesso-cliente.js (18/11/2026, a senha por pessoa na Área do Cliente), sem rede: um banco e um login de
// mentira. Rodar: node robo/teste-acesso-cliente.js
const assert = require('assert');
const { iniciarAcessoCliente } = require('./acesso-cliente');
const core = () => require('./gerado/danfse');

const T1 = 'a'.repeat(40), T2 = 'b'.repeat(40);
const respostas = {};
const convites = [];
const usuariosDaEquipe = new Set(['uid-equipe']);
const db = {
  collection: nome => ({
    add: async x => { convites.push(x); },
    doc: id => ({
      update: async c => { if (nome === 'areaClientePessoas') respostas[id] = Object.assign({}, respostas[id], c); },
      get: async () => ({ exists: nome === 'usuarios' && usuariosDaEquipe.has(id) }),
    }),
  }),
};
const contas = new Map([['vitor@nilma.com', { uid: 'uid-equipe', email: 'vitor@nilma.com', customClaims: null }]]);
const chamadas = [];
let n = 0;
const auth = {
  listUsers: async () => { chamadas.push('listar'); return { users: [...contas.values()] }; },
  getUserByEmail: async e => { const u = contas.get(e); if (!u) { const err = new Error('não achou'); err.code = 'auth/user-not-found'; throw err; } return u; },
  createUser: async ({ email }) => { const u = { uid: 'uid-' + (++n), email, customClaims: null }; contas.set(email, u); chamadas.push('criar ' + email); return u; },
  setCustomUserClaims: async (uid, c) => { for (const u of contas.values()) if (u.uid === uid) u.customClaims = c; chamadas.push('permissoes ' + uid + ' ' + c.a.length); },
  revokeRefreshTokens: async uid => { chamadas.push('derrubar ' + uid); },
  updateUser: async (uid, c) => { chamadas.push('senha ' + uid + ' ' + (c.password && c.password.length >= 32 ? 'aleatoria' : '?')); },
};
const ouvintes = {};
const ouvir = (nome, _c, f) => { ouvintes[nome] = f; return () => {}; };
const snap = docs => ({ docs: docs.map(([id, x]) => ({ id, data: () => x, get: k => x[k] })) });

(async () => {
  const r = iniciarAcessoCliente({ db, auth, log: () => {}, ouvir, core });
  try {
    ouvintes['Acesso do cliente: links das empresas'](snap([['462', { token: T1 }], ['515', { token: T2 }]]));
    ouvintes['Acesso do cliente: pessoas'](snap([
      ['462_maria', { codigo: 462, nome: 'Maria', email: 'maria@padaria.com', ativo: true }],
      ['515_maria', { codigo: 515, nome: 'Maria', email: 'maria@padaria.com', ativo: true }],
      ['462_vitor', { codigo: 462, nome: 'Vitor', email: 'vitor@nilma.com', ativo: true }],
      ['999_jose', { codigo: 999, nome: 'José', email: 'jose@x.com', ativo: true }],
    ]));
    await r.rodar();
    // a Maria: um login, as duas empresas, pronta nas duas fichas
    assert.deepStrictEqual(contas.get('maria@padaria.com').customClaims, { cliente: true, a: [T1, T2] });
    assert.strictEqual(respostas['462_maria'].situacao, 'pronto');
    assert.strictEqual(respostas['515_maria'].situacao, 'pronto');
    // a conta da equipe nunca vira cliente
    assert.strictEqual(contas.get('vitor@nilma.com').customClaims, null, 'a conta da equipe não ganha permissão de cliente');
    assert.match(respostas['462_vitor'].erro, /equipe/);
    // a empresa sem link: erro na ficha, sem link no login
    assert.strictEqual(respostas['999_jose'].situacao, 'erro');
    assert.match(respostas['999_jose'].erro, /link/);

    // o convite de criar a senha: um só para a Maria (duas empresas); nada para a equipe nem para a empresa sem link
    assert.deepStrictEqual(convites.map(c => [c.email, c.token]), [['maria@padaria.com', T1]]);
    convites.length = 0;

    // tirar a Maria da 515: a lista diminui e as sessões caem
    chamadas.length = 0;
    ouvintes['Acesso do cliente: pessoas'](snap([
      ['462_maria', { codigo: 462, nome: 'Maria', email: 'maria@padaria.com', ativo: true, situacao: 'pronto' }],
      ['515_maria', { codigo: 515, nome: 'Maria', email: 'maria@padaria.com', ativo: false, situacao: 'pronto' }],
    ]));
    await r.rodar();
    assert.deepStrictEqual(contas.get('maria@padaria.com').customClaims, { cliente: true, a: [T1] });
    assert.ok(chamadas.some(c => c.startsWith('derrubar')), 'tirar uma empresa derruba as sessões');
    assert.strictEqual(respostas['515_maria'].situacao, 'tirada');
    assert.deepStrictEqual(convites, [], 'quem já estava pronta não recebe convite de novo');

    // religada: volta a ficar pronta; sem convite para quem já entrou alguma vez
    contas.get('maria@padaria.com').metadata = { lastSignInTime: 'x' };
    ouvintes['Acesso do cliente: pessoas'](snap([
      ['462_maria', { codigo: 462, nome: 'Maria', email: 'maria@padaria.com', ativo: true, situacao: 'pronto' }],
      ['515_maria', { codigo: 515, nome: 'Maria', email: 'maria@padaria.com', ativo: true, situacao: 'tirada' }],
    ]));
    await r.rodar();
    assert.strictEqual(respostas['515_maria'].situacao, 'pronto');
    assert.deepStrictEqual(convites, [], 'quem já tem senha não recebe convite');
    ouvintes['Acesso do cliente: pessoas'](snap([
      ['462_maria', { codigo: 462, nome: 'Maria', email: 'maria@padaria.com', ativo: true, situacao: 'pronto' }],
      ['515_maria', { codigo: 515, nome: 'Maria', email: 'maria@padaria.com', ativo: false, situacao: 'tirada' }],
    ]));
    await r.rodar();

    // nada mudou: não chama o login de novo
    chamadas.length = 0;
    await r.rodar();
    assert.deepStrictEqual(chamadas, [], 'sem mudança, sem chamada');
    // a conta que um estranho criou antes com o e-mail do cliente (auditoria de segurança, 24/11/2026): senha zerada e sessões
    // derrubadas antes dos links; a que o robô já marcou como cliente, não
    contas.set('ana@loja.com', { uid: 'uid-estranho', email: 'ana@loja.com', customClaims: null });
    chamadas.length = 0;
    ouvintes['Acesso do cliente: pessoas'](snap([
      ['462_maria', { codigo: 462, nome: 'Maria', email: 'maria@padaria.com', ativo: true, situacao: 'pronto' }],
      ['462_ana', { codigo: 462, nome: 'Ana', email: 'ana@loja.com', ativo: true }],
    ]));
    await r.rodar();
    assert.deepStrictEqual(chamadas.slice(0, 2), ['senha uid-estranho aleatoria', 'derrubar uid-estranho'], 'zera antes de dar os links');
    assert.deepStrictEqual(contas.get('ana@loja.com').customClaims, { cliente: true, a: [T1] });
    assert.deepStrictEqual(convites.map(c => c.email), ['ana@loja.com'], 'a conta zerada recebe o convite');
    assert.ok(!chamadas.some(c => c.includes('uid-1 ')) || !chamadas.some(c => c.startsWith('senha uid-1')), 'a Maria (já cliente) não é zerada');

    // trocaram o e-mail da Ana: o login antigo perde os links; o da equipe com a marca de cliente não é tocado
    contas.get('vitor@nilma.com').customClaims = { cliente: true, a: [T1] };
    chamadas.length = 0;
    const comEmail = email => snap([
      ['462_maria', { codigo: 462, nome: 'Maria', email: 'maria@padaria.com', ativo: true, situacao: 'pronto' }],
      ['462_ana', { codigo: 462, nome: 'Ana', email, ativo: true, situacao: 'pronto' }],
    ]);
    ouvintes['Acesso do cliente: pessoas'](comEmail('ana@nova.com'));
    await r.rodar();
    assert.deepStrictEqual(contas.get('ana@loja.com').customClaims, { cliente: true, a: [] });
    assert.ok(chamadas.includes('derrubar uid-estranho'), 'as sessões do e-mail antigo caem');
    assert.deepStrictEqual(contas.get('ana@nova.com').customClaims, { cliente: true, a: [T1] });
    assert.deepStrictEqual(contas.get('vitor@nilma.com').customClaims, { cliente: true, a: [T1] });
    assert.deepStrictEqual(contas.get('maria@padaria.com').customClaims, { cliente: true, a: [T1] });
    // voltou o e-mail antigo: volta a abrir
    ouvintes['Acesso do cliente: pessoas'](comEmail('ana@loja.com'));
    await r.rodar();
    assert.deepStrictEqual(contas.get('ana@loja.com').customClaims, { cliente: true, a: [T1] });
    // sem ficha nenhuma: não corta ninguém; e sem mudança, não lista de novo
    chamadas.length = 0;
    ouvintes['Acesso do cliente: pessoas'](snap([]));
    await r.rodar();
    assert.deepStrictEqual(chamadas, []);

    console.log('teste-acesso-cliente: ok');
  } finally { r.parar(); }
})().catch(e => { console.error(e); process.exit(1); });
