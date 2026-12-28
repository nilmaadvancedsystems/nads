'use strict';
// O acesso por pessoa à Área do Cliente (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma por
// pessoa"; desenho em docs/acessorias/desenho-senha-por-pessoa.md). Roda no robô da nuvem (o vigia), que tem o Admin SDK.
//
// A equipe cadastra a pessoa no nads (areaClientePessoas/{id}: codigo, nome, email, ativo). Este robô:
//   - acha o link de cada empresa (areasClientePorEmpresa/{codigo}.token: trocar o link não tira a senha);
//   - para cada e-mail, cria o login no Firebase SEM senha (a pessoa cria a dela pelo "Criar ou trocar a senha" da tela de
//     entrar, o e-mail do próprio Firebase) e põe no login as permissões { cliente: true, a: [tokens] } (core:
//     permissoesPorEmail), que a regra do banco confere;
//   - tirou a pessoa (ativo false) ou ela ficou sem empresa: a lista vazia e as sessões derrubadas (revokeRefreshTokens);
//   - responde na ficha: situacao 'pronto' (já entra), 'erro' (com o motivo) ou 'tirada' (assim o religado não aparece "Pode
//     entrar" antes da hora);
//   - ficou pronta agora e a pessoa nunca entrou: pede o e-mail de criar a senha (24/12/2026), pela mesma caixa da tela
//     (areaClienteSenhas, que o senha-cliente.js atende).
//   - o login que ficou de fora das fichas (trocaram o e-mail da pessoa ou apagaram a ficha) perde os links (25/12/2026).
// NUNCA mexe numa conta da equipe (quem tem usuarios/{uid}): a ficha fica com erro e o login dela não muda.
// Leituras: dois ouvintes pequenos (as fichas e os ponteiros das empresas); a conta só quando algo muda.

const crypto = require('crypto');
const ESPERA_MS = 5000;

/** deps: { db, auth (getAuth() do firebase-admin), log, ouvir, core: () => o pacote gerado } */
function iniciarAcessoCliente({ db, auth, log, ouvir, core }) {
  const fichas = new Map();     // id -> { codigo, nome, email, ativo, situacao, erro, uid }
  const tokenDe = new Map();    // codigo -> token
  const aplicado = new Map();   // email -> JSON das permissões já gravadas (para não chamar o Auth à toa)
  let prontos = { fichas: false, ponteiros: false };
  let emailsVistos = null;      // os e-mails das fichas na última varredura dos logins; null = ainda não varreu
  let relogio = null;
  let rodando = false, deNovo = false;

  const agendar = () => { if (!prontos.fichas || !prontos.ponteiros) return; clearTimeout(relogio); relogio = setTimeout(() => void rodar(), ESPERA_MS); };

  async function responder(id, campos) {
    const f = fichas.get(id);
    if (!f || (f.situacao === campos.situacao && (f.erro || '') === (campos.erro || '') && (!campos.uid || f.uid === campos.uid))) return;
    try { await db.collection('areaClientePessoas').doc(id).update(Object.assign({ respondidoEm: new Date().toISOString() }, campos)); }
    catch (e) { log('Acesso do cliente: não deu para responder na ficha', id, '-', e.message); }
  }

  // o login de cliente cujo e-mail não está em ficha nenhuma: tira os links e derruba as sessões. A lista inteira dos logins
  // só é lida ao ligar e quando some um e-mail das fichas. Sem ficha nenhuma, não corta ninguém (parece leitura errada).
  async function cortarSemFicha(porEmail) {
    if (!porEmail.size || (emailsVistos && [...emailsVistos].every(e => porEmail.has(e)))) { if (emailsVistos) emailsVistos = new Set(porEmail.keys()); return; }
    const P = core();
    let pagina, falhou = false;
    do {
      const r = await auth.listUsers(1000, pagina);
      for (const u of r.users) {
        const c = u.customClaims;
        if (!c || c.cliente !== true || !Array.isArray(c.a) || !c.a.length) continue;
        const email = P.normalizarEmail(u.email || '');
        if (porEmail.has(email)) continue;
        try {
          if ((await db.collection('usuarios').doc(u.uid).get()).exists) continue;
          await auth.setCustomUserClaims(u.uid, { cliente: true, a: [] });
          await auth.revokeRefreshTokens(u.uid);
          aplicado.delete(email);
          log('Acesso do cliente:', email || u.uid, '- não está mais em ficha nenhuma: acesso cortado');
        } catch (e) { falhou = true; log('Acesso do cliente:', email || u.uid, 'não deu para cortar -', e.message); }
      }
      pagina = r.pageToken;
    } while (pagina);
    // se algum não foi cortado, a próxima rodada varre de novo
    emailsVistos = falhou ? null : new Set(porEmail.keys());
  }

  async function rodar() {
    if (rodando) { deNovo = true; return; }
    rodando = true;
    try {
      const P = core();
      const lista = [...fichas.entries()].map(([id, f]) => ({ id, email: f.email, ativo: f.ativo !== false, tokens: tokenDe.has(Number(f.codigo)) ? [tokenDe.get(Number(f.codigo))] : [] }));
      const porEmail = P.permissoesPorEmail(lista);
      await cortarSemFicha(porEmail).catch(e => log('Acesso do cliente: a varredura dos logins falhou -', e.message));
      for (const [email, perm] of porEmail) {
        const minhas = lista.filter(f => P.normalizarEmail(f.email) === email);
        const chave = JSON.stringify(perm);
        if (aplicado.get(email) === chave && minhas.every(f => fichas.get(f.id).situacao === (f.ativo ? 'pronto' : 'tirada'))) continue;
        try {
          let user = await auth.getUserByEmail(email).catch(e => (e && e.code === 'auth/user-not-found' ? null : Promise.reject(e)));
          for (const f of minhas) if (!f.ativo) await responder(f.id, { situacao: 'tirada', erro: '' });
          // cada ficha ativa recebe UMA resposta por volta (28/12/2026): com duas diferentes ("sem link" e depois "é da equipe"),
          // cada gravação acordava o robô e ele gravava em círculo, ~1.300 por hora (teste-acesso-cliente-circulo.js)
          // sem link nenhum e sem login: nada a criar; avisa na ficha (a pessoa ainda não tem o que abrir)
          if (!user && !perm.a.length) {
            for (const f of minhas) if (f.ativo) await responder(f.id, { situacao: 'erro', erro: 'A empresa ainda não tem link na Área do Cliente.' });
            aplicado.set(email, chave);
            continue;
          }
          // a conta da equipe nunca vira cliente
          if (user && (await db.collection('usuarios').doc(user.uid).get()).exists) {
            for (const f of minhas) if (f.ativo) await responder(f.id, { situacao: 'erro', erro: 'Este e-mail é de alguém da equipe do escritório. Use outro e-mail.' });
            aplicado.set(email, chave);
            continue;
          }
          // quem nunca entrou precisa do e-mail de criar a senha; quem já entrou (outra empresa) usa a senha que tem
          let semSenha = !user || !(user.metadata && user.metadata.lastSignInTime);
          if (!user) user = await auth.createUser({ email, emailVerified: false, disabled: false });
          // a conta que já existia sem a marca de cliente não foi o robô que fez (auditoria de segurança, 24/11/2026): pode ser de
          // um estranho que se adiantou com o e-mail do cliente. Senha aleatória e sessões derrubadas antes dos links; a pessoa
          // cria a senha dela pelo Pedir senha (core areaCliente/acessoPorPessoa.ts, contaPrecisaZerar)
          else if (perm.a.length && P.contaPrecisaZerar(user.customClaims)) {
            await auth.updateUser(user.uid, { password: crypto.randomBytes(32).toString('base64url') });
            await auth.revokeRefreshTokens(user.uid);
            semSenha = true;
            log('Acesso do cliente:', email, '- a conta já existia sem ser do robô: senha zerada');
          }
          if (!P.mesmasPermissoes(user.customClaims, perm)) {
            // a lista de antes, lida ANTES de gravar a nova
            const antes = user.customClaims && Array.isArray(user.customClaims.a) ? user.customClaims.a.slice() : [];
            await auth.setCustomUserClaims(user.uid, perm);
            // tirou alguma empresa (ou todas): as sessões abertas caem e o login volta a pedir senha
            if (antes.some(t => !perm.a.includes(t))) await auth.revokeRefreshTokens(user.uid);
            log('Acesso do cliente:', email, '->', perm.a.length, perm.a.length === 1 ? 'link' : 'links');
          }
          // a ficha que ainda não estava pronta: um convite só, mesmo com várias empresas
          const nova = minhas.find(f => f.ativo && f.tokens.length && fichas.get(f.id).situacao !== 'pronto');
          for (const f of minhas) if (f.ativo) await responder(f.id, { situacao: f.tokens.length ? 'pronto' : 'erro', erro: f.tokens.length ? '' : 'A empresa ainda não tem link na Área do Cliente.', uid: user.uid });
          if (nova && semSenha) await db.collection('areaClienteSenhas').add({ token: nova.tokens[0], email, criadoEm: new Date().toISOString() }).catch(e => log('Acesso do cliente: o convite da senha não saiu -', e.message));
          aplicado.set(email, chave);
        } catch (e) {
          log('Acesso do cliente:', email, 'falhou -', e.message);
          for (const f of minhas) if (f.ativo) await responder(f.id, { situacao: 'erro', erro: 'O robô não conseguiu criar o acesso (' + String(e.code || e.message).slice(0, 80) + ').' });
        }
      }
    } finally {
      rodando = false;
      if (deNovo) { deNovo = false; agendar(); }
    }
  }

  const pararFichas = ouvir('Acesso do cliente: pessoas', () => db.collection('areaClientePessoas'), snap => {
    fichas.clear();
    for (const d of snap.docs) {
      const x = d.data() || {};
      if (!x.email || !x.codigo) continue;
      fichas.set(d.id, { codigo: Number(x.codigo), nome: String(x.nome || ''), email: String(x.email), ativo: x.ativo !== false, situacao: String(x.situacao || ''), erro: String(x.erro || ''), uid: String(x.uid || '') });
    }
    prontos.fichas = true;
    agendar();
  }, log);
  const pararPonteiros = ouvir('Acesso do cliente: links das empresas', () => db.collection('areasClientePorEmpresa'), snap => {
    tokenDe.clear();
    for (const d of snap.docs) { const t = d.get('token'); if (typeof t === 'string') tokenDe.set(Number(d.id), t); }
    prontos.ponteiros = true;
    agendar();
  }, log);

  return { rodar, parar: () => { clearTimeout(relogio); pararFichas(); pararPonteiros(); } };
}

module.exports = { iniciarAcessoCliente };
