'use strict';
// O e-mail de criar ou trocar a senha da Área do Cliente pelo robô do escritório (19/11/2026; o dono: "Sim, pelo robô",
// depois de o Firebase travar a mudança dos modelos de e-mail do projeto). Roda no robô da nuvem (o vigia).
//
// O site deixa o pedido em areaClienteSenhas { token, email, criadoEm } (sem login). Este robô:
//   - apaga o pedido na hora (a caixa só serve de entrada);
//   - confere o pedido (core: pedidoDeSenha) e os limites (3 por e-mail e 100 no total por dia);
//   - só manda se o login daquele e-mail tem o link nas permissões (o mesmo que a regra do banco confere) e não é da equipe;
//   - gera o código pelo Firebase (generatePasswordResetLink) e manda o e-mail da Nilma, em português, com o link da
//     página própria (/cliente/senha), pela caixa naoresponda (Hostinger; reserva: a do robô), no freio de envios do robô.
// Desde 24/12/2026 o pedido da tela de entrar vem sem o link, só com o e-mail (o do Firebase caía no spam): vale se o login
// abre alguma empresa. O nome da empresa só vai no e-mail quando é uma só.
// E-mail sem acesso: nada sai e nada fica registrado com o e-mail (só a contagem no log).

const POR_EMAIL_POR_DIA = 3;
const TOTAL_POR_DIA = 100;
const FILA_MAXIMA = 300;
const diaIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** deps: { db, auth, log, ouvir, core, correio: { enviar, podeEnviar, contar }, agora } */
function iniciarSenhaDoCliente({ db, auth, log, ouvir, core, correio, agora = () => new Date() }) {
  const hoje = { dia: '', total: 0, porEmail: new Map() };
  const tratando = new Set();

  async function tratar(doc) {
    if (tratando.has(doc.id)) return 'ja';
    tratando.add(doc.id);
    try {
      const x = doc.data() || {};
      await doc.ref.delete().catch(() => {});
      const P = core();
      const semLink = x.token === undefined;
      const p = semLink ? P.pedidoDeSenhaSemLink(x.email) : P.pedidoDeSenha(x.token, x.email);
      if (!p) return 'torto';
      const dia = diaIso(agora());
      if (hoje.dia !== dia) { hoje.dia = dia; hoje.total = 0; hoje.porEmail.clear(); }
      if (hoje.total >= TOTAL_POR_DIA || (hoje.porEmail.get(p.email) || 0) >= POR_EMAIL_POR_DIA) return 'limite';
      const user = await auth.getUserByEmail(p.email).catch(() => null);
      if (!user) return 'sem acesso';
      // só o e-mail que tem conta entra na contagem: o pedido sem link é aberto, e e-mails inventados encheriam a memória do robô
      hoje.porEmail.set(p.email, (hoje.porEmail.get(p.email) || 0) + 1);
      // só quem tem o link no login (a mesma conta da regra do banco) e não é da equipe
      const links = semLink ? P.linksDoLogin(user.customClaims) : [p.token];
      if (!links.length || !P.clienteAbreOLink(user.customClaims, links[0])) return 'sem acesso';
      if ((await db.collection('usuarios').doc(user.uid).get()).exists) return 'equipe';
      // o total do dia só conta o pedido de quem tem acesso (auditoria de segurança, 24/11/2026): contando antes, quem tinha um
      // link qualquer gastava os 100 do dia com e-mails inventados e ninguém mais recebia a senha
      hoje.total++;
      const link = P.linkDaPaginaDeSenha(await auth.generatePasswordResetLink(p.email));
      if (!link) { log('Senha do cliente: o Firebase não devolveu o código'); return 'sem codigo'; }
      const linkDoc = links.length === 1 ? await db.collection('areasCliente').doc(links[0]).get() : null;
      const empresa = String((linkDoc && linkDoc.exists && linkDoc.get('nome')) || '');
      const email = P.emailDeSenha(empresa, link);
      if (!correio.podeEnviar(1)) { log('Senha do cliente: o freio de envios segurou um e-mail'); return 'freio'; }
      // o e-mail bonito (o desenho dos e-mails do escritório) e o texto puro junto
      const visual = require('./email-html').htmlDaSenha({ assunto: email.assunto, empresa, link });
      await correio.enviar({ para: p.email, assunto: email.assunto, corpo: email.texto, html: visual.html, imagens: visual.imagens });
      correio.contar();
      log('Senha do cliente: e-mail de senha enviado (' + p.email.replace(/^(.).*(@.*)$/, '$1***$2') + ')');
      return 'enviado';
    } catch (e) {
      log('Senha do cliente: falhou -', e.message);
      return 'erro';
    } finally { tratando.delete(doc.id); }
  }

  // um pedido por vez (25/12/2026): muitos juntos para o mesmo e-mail passavam todos pelo limite antes de o primeiro contar.
  // A caixa é aberta: o que passa da fila é apagado sem consultar nada
  const naFila = new Set();
  let fila = Promise.resolve();
  function receber(docs) {
    for (const d of docs) {
      if (naFila.has(d.id)) continue;
      if (naFila.size >= FILA_MAXIMA) { void d.ref.delete().catch(() => {}); continue; }
      naFila.add(d.id);
      fila = fila.then(() => tratar(d)).then(() => { naFila.delete(d.id); });
    }
    return fila;
  }

  const parar = ouvir('Senha do cliente: pedidos', () => db.collection('areaClienteSenhas'), snap => { void receber(snap.docs); }, log);
  return { tratar, receber, parar };
}

module.exports = { iniciarSenhaDoCliente };
