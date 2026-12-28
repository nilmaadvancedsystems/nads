'use strict';
// O robô do acesso não pode gravar em círculo (28/12/2026): a ficha de empresa sem link com o e-mail de alguém da equipe
// recebia dois erros alternados, cada gravação acordava o robô, e eram ~1.300 gravações por hora. Aqui o banco de mentira
// devolve a gravação ao ouvinte, como o de verdade: depois de poucas voltas, nada mais pode ser gravado.
// Rodar: node robo/teste-acesso-cliente-circulo.js
const assert = require('assert');
const { iniciarAcessoCliente } = require('./acesso-cliente');
const core = () => require('./gerado/danfse');

async function assentar({ ficha, conta, equipe = false, falha = false }) {
  const x = Object.assign({ nome: 'Pessoa', email: 'pessoa@exemplo.com', ativo: true }, ficha);
  let gravacoes = 0;
  const ouvintes = {};
  const db = { collection: nome => ({
    add: async () => {},
    doc: () => ({
      update: async c => { if (nome === 'areaClientePessoas') { gravacoes++; Object.assign(x, c); } },
      get: async () => ({ exists: nome === 'usuarios' && equipe }),
    }),
  }) };
  let user = conta || null;
  const auth = {
    listUsers: async () => ({ users: user ? [user] : [] }),
    getUserByEmail: async () => { if (!user) { const e = new Error('não achou'); e.code = 'auth/user-not-found'; throw e; } return user; },
    createUser: async ({ email }) => (user = { uid: 'u1', email, customClaims: null }),
    setCustomUserClaims: async (_u, c) => { if (falha) throw new Error('fora do ar'); user.customClaims = c; },
    revokeRefreshTokens: async () => {}, updateUser: async () => {},
  };
  const snap = docs => ({ docs: docs.map(([id, d]) => ({ id, data: () => Object.assign({}, d), get: k => d[k] })) });
  const r = iniciarAcessoCliente({ db, auth, log: () => {}, ouvir: (n, _c, f) => { ouvintes[n] = f; return () => {}; }, core });
  try {
    ouvintes['Acesso do cliente: links das empresas'](snap([['462', { token: 'a'.repeat(40) }]]));
    const volta = async () => { const antes = gravacoes; ouvintes['Acesso do cliente: pessoas'](snap([['p1', x]])); await r.rodar(); return gravacoes - antes; };
    for (let i = 0; i < 3; i++) await volta();
    const depois = await volta() + await volta();
    return { depois, erro: x.erro, situacao: x.situacao };
  } finally { r.parar(); }
}

(async () => {
  const conta = () => ({ uid: 'u1', email: 'pessoa@exemplo.com', customClaims: null });
  const casos = [
    ['da equipe, empresa sem link', { ficha: { codigo: 999 }, conta: conta(), equipe: true }, 'erro', /equipe/],
    ['da equipe, empresa com link', { ficha: { codigo: 462 }, conta: conta(), equipe: true }, 'erro', /equipe/],
    ['sem login, empresa sem link', { ficha: { codigo: 999 } }, 'erro', /link/],
    ['com login, empresa sem link', { ficha: { codigo: 999 }, conta: conta() }, 'erro', /link/],
    ['login fora do ar, empresa sem link', { ficha: { codigo: 999 }, conta: conta(), falha: true }, 'erro', /não conseguiu/],
    ['login fora do ar, empresa com link', { ficha: { codigo: 462 }, conta: conta(), falha: true }, 'erro', /não conseguiu/],
    ['tudo certo', { ficha: { codigo: 462 } }, 'pronto', /^$/],
    ['tirada', { ficha: { codigo: 462, ativo: false }, conta: conta() }, 'tirada', /^$/],
  ];
  let ruins = 0;
  for (const [nome, o, situacao, erro] of casos) {
    const r = await assentar(o);
    try {
      assert.strictEqual(r.depois, 0, 'continua gravando sem nada ter mudado');
      assert.strictEqual(r.situacao, situacao); assert.match(r.erro || '', erro);
      console.log('ok  ', nome);
    } catch (e) { ruins++; console.log('ERRO', nome, '-', e.message.split('\n')[0]); }
  }
  if (ruins) process.exit(1);
  console.log('acesso-cliente: sem círculo em ' + casos.length + ' casos');
})();
