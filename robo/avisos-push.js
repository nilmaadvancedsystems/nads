// Avisos no celular, enviados pelo PC do robô.
//
// O app já pede permissão de notificação e guarda o token de cada aparelho em
// usuarios/{uid}.fcmTokens, mas ninguém enviava nada: enviar exige credencial
// de servidor, e o sistema não tem servidor. Tem este PC, que já fica ligado
// pro robô do Gmail e já fala com o Firestore — então é ele que avisa.
//
//   - parada nova na rota  -> quem é office boy (menos quem a colocou)
//   - entrega não realizada -> quem é admin      (menos quem registrou)
//
// Sem custo e sem passo novo pra equipe. Com o PC desligado não há aviso; o
// app continua funcionando igual.
const { getMessaging } = require('firebase-admin/messaging');

const JANELA_MS = 20000;   // junta o que acontece em 20s num aviso só (rota montada de uma vez)

/**
 * Só o envio (sem ouvir o banco): quem não é o vigia (o suporte e o FGTS, no claude-do-pc) avisa por aqui, sem repetir
 * os avisos da rota. Devolve { enviar, enviarPara }; os dois devolvem quantos aparelhos receberam o pedido.
 */
function criarEnvio(db, log) {

  // a equipe muda pouco: uma leitura dos usuários vale por 10 minutos
  let usuariosLidos = null, usuariosEm = 0;
  async function usuarios() {
    if (!usuariosLidos || Date.now() - usuariosEm > 10 * 60000) {
      const snap = await db.collection('usuarios').get();
      usuariosLidos = snap.docs.map(d => ({ id: d.id, data: () => d.data() }));
      usuariosEm = Date.now();
    }
    return usuariosLidos;
  }
  async function tokensDe(papel, menosEmail) {
    const alvos = [];
    (await usuarios()).forEach(d => {
      const u = d.data();
      const papeis = Array.isArray(u.roles) ? u.roles : [];
      // papel vazio = todo mundo que tem aviso ligado (usado pelos lembretes do escritório)
      if (papel && !papeis.includes(papel)) return;
      if (menosEmail && String(u.email || '').toLowerCase() === String(menosEmail).toLowerCase()) return;
      (Array.isArray(u.fcmTokens) ? u.fcmTokens : []).forEach(t => alvos.push({ uid: d.id, token: t }));
    });
    return alvos;
  }

  async function enviar(papel, menosEmail, titulo, corpo, tag, link) {
    return mandar(await tokensDe(papel, menosEmail), titulo, corpo, tag, link);
  }
  // pra pessoas certas (o responsável da tarefa, quem cobre as férias)
  async function enviarPara(uids, titulo, corpo, tag, link) {
    const quero = new Set(uids || []);
    const alvos = [];
    (await usuarios()).forEach(d => { if (quero.has(d.id)) (Array.isArray(d.data().fcmTokens) ? d.data().fcmTokens : []).forEach(t => alvos.push({ uid: d.id, token: t })); });
    return mandar(alvos, titulo, corpo, tag, link);
  }
  async function mandar(alvos, titulo, corpo, tag, link) {
    if (!alvos.length) return 0;
    // Só "data": o service worker do app monta o aviso e sabe o que abrir no toque
    const r = await getMessaging().sendEachForMulticast({
      tokens: alvos.map(a => a.token),
      data: { titulo, corpo, tag, link: link || 'https://nilmaadvancedsystems.github.io/Entregas/entregas.html' },
      webpush: { headers: { Urgency: 'high' } },
      // o app do Entregas para Android (01/12/2026, apps/app-entregas): lá não há service worker, então o próprio Android
      // mostra o aviso (no canal "entregas", com som). Os aparelhos do navegador ignoram esta parte.
      android: { priority: 'high', notification: Object.assign({ title: titulo, body: corpo || '', channelId: 'entregas' }, tag ? { tag } : {}) },
    });
    const erro = (r.responses.find(x => x.error) || {}).error;
    log('aviso "' + titulo + '":', r.successCount, 'entregue(s),', r.failureCount, 'falha(s)' + (erro ? ' (' + (erro.code || erro.message) + ')' : ''));
    // token morto (app desinstalado, permissão tirada) sai do cadastro
    const { FieldValue } = require('firebase-admin/firestore');
    r.responses.forEach((resp, i) => {
      const codigo = resp.error && resp.error.code;
      if (codigo === 'messaging/registration-token-not-registered' || codigo === 'messaging/invalid-registration-token') {
        db.collection('usuarios').doc(alvos[i].uid).update({ fcmTokens: FieldValue.arrayRemove(alvos[i].token) }).catch(() => {});
        usuariosLidos = null;
      }
    });
    return alvos.length;
  }
  return { enviar, enviarPara };
}

function iniciarAvisos(db, log) {
  const ligadoEm = new Date().toISOString();
  const { enviar, enviarPara } = criarEnvio(db, log);

  // agrupa por quem fez, pra não mandar 12 avisos quando o admin monta a rota
  function agrupador(aoFechar) {
    const grupos = new Map();
    return (chave, item) => {
      let g = grupos.get(chave);
      if (!g) {
        g = { itens: [] };
        grupos.set(chave, g);
        g.relogio = setTimeout(() => {
          grupos.delete(chave);
          aoFechar(chave, g.itens).catch(err => log('aviso não saiu:', err.message));
        }, JANELA_MS);
      }
      g.itens.push(item);
    };
  }

  const novaParada = agrupador(async (criadoPor, itens) => {
    const nomes = [...new Set(itens.map(e => e.clienteNome || 'cliente'))];
    const titulo = itens.length === 1 ? 'Parada nova na rota' : itens.length + ' paradas novas na rota';
    const corpo = nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais ' + (nomes.length - 3) : '');
    await enviar('office_boy', criadoPor, titulo, corpo, 'rota-nova');
  });
  const naoEntregue = agrupador(async (feitoPor, itens) => {
    const e = itens[0];
    const titulo = itens.length === 1 ? 'Entrega não realizada' : itens.length + ' entregas não realizadas';
    const corpo = (e.clienteNome || 'cliente') + (e.motivoFalha ? ': ' + e.motivoFalha : '') +
      (e.entregadoPorNome ? ' (' + e.entregadoPorNome + ')' : '');
    await enviar('admin', feitoPor, titulo, corpo, 'entrega-falha');
  });

  // Só o que acontece DEPOIS de o vigia ligar: a primeira leva do ouvinte traz
  // tudo que já existia, e avisar disso seria uma rajada a cada reinício.
  // Consulta pelo que foi CRIADO depois de o vigia ligar (e filtra "pendente"
  // aqui): ouvir todas as pendentes lia a rota inteira a cada partida.
  const { ouvir } = require('./ouvinte');
  const jaAvisadas = new Set();
  ouvir('avisos (rota)', () => db.collection('entregas').where('criadoEm', '>=', ligadoEm), snap => {
    snap.docChanges().forEach(m => {
      if (m.type !== 'added' || jaAvisadas.has(m.doc.id)) return;
      const e = m.doc.data();
      // a parada de uma tarefa (tarefaId) já avisa pela tarefa nova: um aviso só. A tentativa seguinte não tem tarefa nova: avisa
      if (e.status !== 'pendente' || (e.tarefaId && !(e.tentativa > 1))) return;
      jaAvisadas.add(m.doc.id);
      novaParada(e.entregadoPor || '', e);
    });
  }, log);
  ouvir('avisos (entregas)', () => db.collection('entregas').where('confirmadoEm', '>=', ligadoEm), snap => {
    snap.docChanges().forEach(m => {
      if (m.type !== 'added') return;
      const e = m.doc.data();
      // a parada que nasceu de uma tarefa do office boy (30/11/2026): confirmada (aqui ou no app do Entregas), a tarefa se conclui
      if (e.tarefaId && (e.status === 'confirmada' || e.status === 'falha') && !jaAvisadas.has('t:' + m.doc.id)) {
        jaAvisadas.add('t:' + m.doc.id);
        fecharTarefaDaParada(e).catch(err => log('a tarefa da parada não fechou:', err.message));
      }
      if (jaAvisadas.has('f:' + m.doc.id) || e.status !== 'falha') return;
      jaAvisadas.add('f:' + m.doc.id);
      naoEntregue(e.entregadoPor || '', e);
    });
  }, log);

  // As Solicitações viraram tarefas (30/11/2026, o dono: "quero que notifique para o office boy"; e o "não tá atualizando nem
  // notificando"): a tarefa nova delegada a alguém avisa no celular dele. Só as criadas depois de o vigia ligar (a primeira
  // leva traria todas). A regra (quem avisa, o texto) é do core: tarefaDoOfficeBoy.ts.
  const core = () => require('./gerado/danfse');
  ouvir('avisos (tarefas)', () => db.collection('nadsTarefasDelegadas').where('criadaEm', '>=', ligadoEm), snap => {
    snap.docChanges().forEach(m => {
      if (m.type !== 'added' || jaAvisadas.has('n:' + m.doc.id)) return;
      jaAvisadas.add('n:' + m.doc.id);
      const a = core().avisoDaTarefaNova(m.doc.data() || {});
      if (a) enviarPara([a.uid], a.titulo, a.corpo, 'tarefa-nova', 'https://nilma-nads.web.app/').catch(err => log('aviso da tarefa não saiu:', err.message));
    });
  }, log);
  async function fecharTarefaDaParada(e) {
    const ref = db.collection('nadsTarefasDelegadas').doc(String(e.tarefaId));
    const s = await ref.get();
    if (!s.exists) return;
    const mudar = core().mudancaPelaParada(s.data() || {}, e, new Date().toISOString());
    if (!mudar) return;
    await ref.update(mudar);
    log('tarefa #' + (s.get('numero') || '?') + (mudar.status === 'concluida' ? ' concluída pela Rota' : ': entrega não realizada'));
  }

  log('avisos no celular ligados (parada nova pro office boy, entrega não realizada pro admin, tarefa nova pro responsável)');
  // quem mais quiser avisar (o vigia de CNPJ) usa o mesmo envio
  return { enviar, enviarPara };
}

module.exports = { iniciarAvisos, criarEnvio };
