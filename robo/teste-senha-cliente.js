'use strict';
// Teste do robo/senha-cliente.js (19/11/2026, o e-mail de senha pelo robô), sem rede. Rodar: node robo/teste-senha-cliente.js
const assert = require('assert');
const { iniciarSenhaDoCliente } = require('./senha-cliente');
const core = () => require('./gerado/danfse');

const T = 'a'.repeat(40), OUTRO = 'b'.repeat(40);
const apagados = [];
const enviados = [];
const db = {
  collection: nome => ({
    doc: id => ({
      get: async () => (nome === 'usuarios' ? { exists: id === 'uid-equipe' } : { exists: true, get: k => (k === 'nome' ? 'PERSONALY COMPANY' : undefined) }),
    }),
  }),
};
const contas = {
  'maria@padaria.com': { uid: 'uid-maria', customClaims: { cliente: true, a: [T] } },
  'ana@padaria.com': { uid: 'uid-ana', customClaims: { cliente: true, a: [T] } },
  'bia@duas.com': { uid: 'uid-bia', customClaims: { cliente: true, a: [T, OUTRO] } },
  'semempresa@x.com': { uid: 'uid-sem', customClaims: { cliente: true, a: [] } },
  'vitor@nilma.com': { uid: 'uid-equipe', customClaims: { cliente: true, a: [T] } },
};
const auth = {
  getUserByEmail: async e => { if (!contas[e]) throw Object.assign(new Error('não'), { code: 'auth/user-not-found' }); return contas[e]; },
  generatePasswordResetLink: async () => 'https://entregas-2e5e2.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=CODIGO_de_teste_123&apiKey=K',
};
const correio = { enviar: async d => { enviados.push(d); }, podeEnviar: () => true, contar: () => {} };
const pedido = (id, x) => ({ id, data: () => x, ref: { delete: async () => { apagados.push(id); } } });

(async () => {
  const r = iniciarSenhaDoCliente({ db, auth, log: () => {}, ouvir: () => () => {}, core, correio, agora: () => new Date(2026, 10, 19, 10) });
  // quem tem o link: o e-mail sai, com o link da página própria e o nome da empresa
  assert.strictEqual(await r.tratar(pedido('p1', { token: T, email: ' Maria@Padaria.com ' })), 'enviado');
  assert.strictEqual(enviados.length, 1);
  assert.strictEqual(enviados[0].para, 'maria@padaria.com');
  assert.ok(enviados[0].corpo.includes('https://cliente.nilmacontabilidade.com/cliente/senha?mode=resetPassword&oobCode=CODIGO_de_teste_123'));
  assert.ok(enviados[0].corpo.includes('PERSONALY COMPANY'));
  // a versão bonita: o botão com o link e a empresa
  assert.ok(enviados[0].html.includes('Criar a minha senha') && enviados[0].html.includes('oobCode=CODIGO_de_teste_123') && enviados[0].html.includes('PERSONALY COMPANY'), 'o e-mail em HTML');
  assert.ok(apagados.includes('p1'), 'o pedido sai da caixa');
  // sem acesso a este link, sem conta, da equipe ou torto: nada sai
  assert.strictEqual(await r.tratar(pedido('p2', { token: OUTRO, email: 'maria@padaria.com' })), 'sem acesso');
  assert.strictEqual(await r.tratar(pedido('p3', { token: T, email: 'ninguem@x.com' })), 'sem acesso');
  assert.strictEqual(await r.tratar(pedido('p4', { token: T, email: 'vitor@nilma.com' })), 'equipe');
  assert.strictEqual(await r.tratar(pedido('p5', { token: 'torto', email: 'maria@padaria.com' })), 'torto');
  assert.strictEqual(enviados.length, 1, 'só o primeiro saiu');
  // o limite de 3 por e-mail por dia (o p2 já contou um)
  assert.strictEqual(await r.tratar(pedido('p6', { token: T, email: 'maria@padaria.com' })), 'enviado');
  assert.strictEqual(await r.tratar(pedido('p7', { token: T, email: 'maria@padaria.com' })), 'limite');
  // e-mails inventados não gastam o total do dia (auditoria de segurança, 24/11/2026): 150 pedidos sem acesso e a Ana ainda recebe
  for (let i = 0; i < 150; i++) assert.strictEqual(await r.tratar(pedido('x' + i, { token: T, email: 'inventado' + i + '@x.com' })), 'sem acesso');
  assert.strictEqual(await r.tratar(pedido('p8', { token: T, email: 'ana@padaria.com' })), 'enviado');
  // o pedido da tela de entrar, sem o link (24/12/2026): vale quem abre alguma empresa, e o limite do dia é o mesmo
  const antes = enviados.length;
  assert.strictEqual(await r.tratar(pedido('s1', { email: ' Ana@Padaria.com ' })), 'enviado');
  assert.ok(enviados[antes].para === 'ana@padaria.com' && enviados[antes].html.includes('PERSONALY COMPANY'));
  assert.strictEqual(await r.tratar(pedido('s2', { email: 'bia@duas.com' })), 'enviado');
  assert.ok(!enviados[antes + 1].html.includes('PERSONALY COMPANY'), 'com duas empresas, o nome de uma só não vai');
  assert.strictEqual(await r.tratar(pedido('s3', { email: 'ninguem@x.com' })), 'sem acesso');
  assert.strictEqual(await r.tratar(pedido('s4', { email: 'semempresa@x.com' })), 'sem acesso');
  assert.strictEqual(await r.tratar(pedido('s5', { email: 'vitor@nilma.com' })), 'equipe');
  assert.strictEqual(await r.tratar(pedido('s6', { email: 'torto' })), 'torto');
  assert.strictEqual(await r.tratar(pedido('s7', { token: null, email: 'ana@padaria.com' })), 'torto');
  assert.strictEqual(await r.tratar(pedido('s8', { email: 'ana@padaria.com' })), 'enviado');
  assert.strictEqual(await r.tratar(pedido('s9', { email: 'ana@padaria.com' })), 'limite');
  assert.strictEqual(enviados.length, antes + 3);
  assert.ok(apagados.includes('s3') && apagados.includes('s6'));
  // muitos pedidos ao mesmo tempo: o limite por e-mail vale, e o que passa da fila é apagado sem consulta
  const r2 = iniciarSenhaDoCliente({ db, auth, log: () => {}, ouvir: () => () => {}, core, correio, agora: () => new Date(2026, 10, 20, 10) });
  const base = enviados.length;
  await r2.receber(Array.from({ length: 400 }, (_, i) => pedido('m' + i, { email: 'maria@padaria.com' })));
  assert.strictEqual(enviados.length - base, 3, 'só 3 e-mails, mesmo com 400 pedidos juntos');
  assert.ok(apagados.includes('m399'));
  console.log('teste-senha-cliente: ok');
})().catch(e => { console.error(e); process.exit(1); });
