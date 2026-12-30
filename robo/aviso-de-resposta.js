// O e-mail ao cliente quando o escritório responde ou conclui a solicitação dele (plano do Acessórias, 17/11/2026, ficha
// aviso-de-resposta, parte B; frase do dono: "Seguir"). Roda no vigia, SÓ NA NUVEM (ROBO_NA_NUVEM), para não mandar duas
// vezes. Ouve chamados respondidos ou concluídos; a conta de quando avisar é do core (areaCliente.precisaAvisar, pelo
// robo/gerado/danfse.js): a última resposta da equipe, mais nova que o último aviso, com 15 minutos de espera para juntar
// as seguidas. O e-mail não leva a resposta: só o título do pedido e o link da Área (a Área não tem chat).
//
//   - A TRAVA (como a do Mandei, robo/mandei.js): enquanto LIBERADO_PARA_CLIENTES for false, o e-mail vai só para os
//     INTERNOS, com "[TESTE]" no assunto e para quem iria no começo do texto;
//   - marca no chamado interno avisoEnviadoEm (o instante da resposta avisada) ou avisoConclusaoEm; o espelho do cliente
//     não leva esses campos (a projeção do chamado é lista branca, area-cliente-regras.js);
//   - freio: no máximo MAX_POR_DIA avisos por dia e o limite do correio do vigia.
const { ouvir } = require('./ouvinte');

const LIBERADO_PARA_CLIENTES = false;
const INTERNOS = ['nilmacontabilidade@gmail.com'];
const MAX_POR_DIA = 40;
const OLHAR_DE_NOVO_MS = 5 * 60 * 1000;
// só os pedidos mexidos nas últimas 48 horas: ao ligar, os respondidos e concluídos do passado não viram uma enxurrada de avisos
const RECENTE_MS = 48 * 36e5;

/** O pedido foi mexido há pouco? (atualizadoEm ISO) */
function recente(c, agora = Date.now()) {
  const t = Date.parse(String((c && c.atualizadoEm) || ''));
  return Number.isFinite(t) && agora - t <= RECENTE_MS;
}

// ---------- o aviso pelo WhatsApp (28/12/2026, a chave avisoPedidos de config/whatsapp) ----------
// Volta separada da do e-mail, com as marcas dela (avisoZapEm, avisoZapConclusaoEm). Vale por 7 dias: fora do expediente
// espera o próximo dia útil. Com a chave desligada só marca, para ligar depois não soltar os avisos do passado.
const ZAP_VALE_MS = 7 * 864e5;
// o chip manda 30 por hora para tudo: os avisos ficam com uma parte, e o resto espera sem marca
const MAX_ZAP_POR_HORA = 10, MAX_ZAP_POR_DIA = 40;
let avisosDoZap = [];
const marcasDoZap = c => Object.assign({}, c, { avisoEnviadoEm: c.avisoZapEm, avisoConclusaoEm: c.avisoZapConclusaoEm });
function marcaDoZap(c, tipo, agora) {
  const m = marcaDoAviso(c, tipo, agora);
  return Object.assign({}, m.avisoEnviadoEm ? { avisoZapEm: m.avisoEnviadoEm } : {}, m.avisoConclusaoEm ? { avisoZapConclusaoEm: m.avisoConclusaoEm } : {});
}
async function avisarPeloWhatsapp({ db, log, chamados, agora, zap = require('./whatsapp'), P = pacote() }) {
  const situacao = zap.situacaoDoAvisoDePedidos(agora.getTime());
  if (situacao === 'espera') return;
  for (const [id, c] of chamados) {
    const em = Date.parse(String((c && c.atualizadoEm) || ''));
    if (!(agora.getTime() - em <= ZAP_VALE_MS)) continue;
    const tipo = P.precisaAvisar(marcasDoZap(c), agora);
    if (!tipo) continue;
    try {
      // a resposta é antiga e o pedido só foi mexido agora (um passo, a conclusão): não é novidade. Marca só ela; a conclusão
      // de agora ainda avisa, na volta seguinte
      const respondida = marcaDoAviso(c, 'resposta', '').avisoEnviadoEm;
      if (tipo === 'resposta' && agora.getTime() - Date.parse(respondida) > ZAP_VALE_MS) {
        await db.collection('chamados').doc(id).update({ avisoZapEm: respondida });
        chamados.set(id, Object.assign({}, c, { avisoZapEm: respondida }));
        continue;
      }
      if (situacao === 'pronto') {
        avisosDoZap = avisosDoZap.filter(t => agora.getTime() - t < 864e5);
        if (avisosDoZap.length >= MAX_ZAP_POR_DIA || avisosDoZap.filter(t => agora.getTime() - t < 36e5).length >= MAX_ZAP_POR_HORA) return;
        avisosDoZap.push(agora.getTime());
      }
      // a marca antes: se cair no meio, o cliente fica sem o aviso, e nunca com dois
      const marca = marcaDoZap(c, tipo, agora.toISOString());
      await db.collection('chamados').doc(id).update(marca);
      chamados.set(id, Object.assign({}, c, marca));
      if (situacao === 'pronto') log('aviso de pedido pelo WhatsApp: ' + (c.empresa || '') + ' - ' + c.titulo + ': ' + await zap.avisarPedidoDaArea(db, c, tipo));
    } catch (err) { log('aviso de pedido pelo WhatsApp: não saiu -', err.message); }
  }
}

// ---------- a confirmação dos documentos enviados (30/12/2026, a chave avisoEnvios) ----------
// O "Enviar para a contabilidade" da Área abre um chamado; a Sona confirma na hora, uma vez (a marca avisoEnvioEm). Só os de hoje:
// ligar o robô, ou a chave, não solta as confirmações do passado.
const CONFIRMA_ATE_MS = 24 * 36e5;
async function confirmarEnvios({ db, log, chamados, agora, zap = require('./whatsapp'), P = pacote() }) {
  const situacao = zap.situacaoDaConfirmacaoDeEnvio();
  if (situacao === 'espera') return;
  for (const [id, c] of chamados) {
    if (!c || c.avisoEnvioEm || !P.ehEnvioDeDocumentos(c) || !(agora.getTime() - Date.parse(String(c.criadoEm || '')) <= CONFIRMA_ATE_MS)) continue;
    const envio = P.envioDoTexto(String((((c.mensagens || []).find(m => m.de === 'cliente')) || {}).texto || ''));
    if (!envio || !envio.total) continue;
    try {
      // a marca antes: se cair no meio, o cliente fica sem a confirmação, e nunca com duas
      const marca = { avisoEnvioEm: agora.toISOString() };
      await db.collection('chamados').doc(id).update(marca);
      chamados.set(id, Object.assign({}, c, marca));
      if (situacao === 'pronto') log('confirmação dos documentos pelo WhatsApp: ' + (c.empresa || '') + ' - ' + c.titulo + ': ' + await zap.confirmarEnvioDaArea(db, c, envio));
    } catch (err) { log('confirmação dos documentos pelo WhatsApp: não saiu -', err.message); }
  }
}
const SITE = 'https://cliente.nilmacontabilidade.com/cliente/';

const pacote = () => require('./gerado/danfse');

/** Para quem vai, com a trava: travado, só os internos (e quem receberia, para o escritório conferir). */
function destinoComTrava(para, { liberado = LIBERADO_PARA_CLIENTES, internos = INTERNOS } = {}) {
  if (liberado) return { para, teste: false };
  return { para: internos.slice(), teste: true, seria: para };
}

/** A marca que vai no chamado depois do aviso (o instante da última resposta avisada, ou da conclusão). */
function marcaDoAviso(c, tipo, agora) {
  if (tipo === 'conclusao') return { avisoConclusaoEm: agora };
  const visiveis = (c.mensagens || []).filter(m => !m.interna && typeof m.em === 'string');
  const ultima = visiveis[visiveis.length - 1];
  return { avisoEnviadoEm: (ultima && ultima.em) || agora, ...(c.situacao === 'concluido' ? { avisoConclusaoEm: agora } : {}) };
}

const diaIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

// deps: { db, log, correio (o do vigia: enviar, podeEnviar, contar) }
function iniciarAvisoDeResposta({ db, log, correio }) {
  const chamados = new Map();
  const hoje = { dia: '', n: 0 };
  let rodando = false;
  async function atender() {
    if (rodando) return;
    rodando = true;
    try {
      const P = pacote();
      const agora = new Date();
      const dia = diaIso(agora);
      if (hoje.dia !== dia) { hoje.dia = dia; hoje.n = 0; }
      await avisarPeloWhatsapp({ db, log, chamados, agora, P }).catch(err => log('aviso de pedido pelo WhatsApp falhou:', err.message));
      let ativos = null;
      for (const [id, c] of chamados) {
        if (!recente(c, agora.getTime())) continue;
        const tipo = P.precisaAvisar(c, agora);
        if (!tipo) continue;
        if (hoje.n >= MAX_POR_DIA || !correio.podeEnviar(1)) break;
        const codigos = (c.codigos || []).map(Number).filter(Boolean);
        if (!codigos.length || !c.token) continue;
        ativos = ativos || await require('./clientes-cache').clientesAtivos(db, log);
        let para;
        try { para = (await require('./envios-do-dp').destinatarios(db, codigos[0], ativos)).para; }
        catch (e) {
          // sem e-mail no cadastro: marca para não tentar de novo a cada volta
          await db.collection('chamados').doc(id).update(marcaDoAviso(c, tipo, agora.toISOString())).catch(() => {});
          continue;
        }
        const email = P.emailDoAviso(c.titulo, SITE + encodeURIComponent(c.token), tipo);
        const destino = destinoComTrava(para);
        try {
          await correio.enviar({ para: destino.para, assunto: (destino.teste ? '[TESTE] ' : '') + email.assunto,
            corpo: (destino.teste ? '(Trava de teste: iria para ' + destino.seria.join(', ') + ')\n\n' : '') + email.corpo });
          correio.contar();
          hoje.n++;
          const marca = marcaDoAviso(c, tipo, agora.toISOString());
          await db.collection('chamados').doc(id).update(marca);
          chamados.set(id, Object.assign({}, c, marca));
          log('aviso de resposta: ' + (c.empresa || c.token.slice(0, 6)) + ' - ' + c.titulo + (destino.teste ? ' (travado: só para o escritório)' : ''));
        } catch (err) {
          log('aviso de resposta: não consegui mandar -', err.message);
          if (/gmail-auth|insufficient|invalid_grant/i.test(err.message)) break;
        }
      }
    } catch (err) { log('aviso de resposta falhou:', err.message); } finally { rodando = false; }
  }
  ouvir('Aviso de resposta: chamados', () => db.collection('chamados').where('situacao', 'in', ['respondido', 'concluido']), snap => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') chamados.delete(ch.doc.id); else chamados.set(ch.doc.id, ch.doc.data());
    }
    void atender();
  }, log);
  // os documentos que acabaram de chegar: o chamado nasce aberto. Um de cada vez, para a mesma confirmação não sair em dobro
  const abertos = new Map();
  let vez = Promise.resolve();
  const confirmar = () => { vez = vez.then(() => confirmarEnvios({ db, log, chamados: abertos, agora: new Date() })).catch(err => log('confirmação dos documentos falhou:', err.message)); };
  ouvir('Aviso de resposta: envios de documentos', () => db.collection('chamados').where('situacao', '==', 'aberto'), snap => {
    const jaFoi = new Map([...abertos].filter(([, c]) => c.avisoEnvioEm));
    abertos.clear();
    for (const d of snap.docs) abertos.set(d.id, Object.assign({}, jaFoi.has(d.id) ? { avisoEnvioEm: jaFoi.get(d.id).avisoEnvioEm } : {}, d.data()));
    confirmar();
  }, log);
  setInterval(confirmar, OLHAR_DE_NOVO_MS);
  // a espera de 15 minutos não muda nada no banco: olha de novo de tempo em tempo
  setInterval(() => { void atender(); }, OLHAR_DE_NOVO_MS);
  log('aviso de resposta pronto' + (LIBERADO_PARA_CLIENTES ? '' : ' (travado: só para o escritório)'));
}

module.exports = { avisarPeloWhatsapp, confirmarEnvios, marcaDoZap, iniciarAvisoDeResposta, destinoComTrava, marcaDoAviso, recente, LIBERADO_PARA_CLIENTES, INTERNOS, MAX_POR_DIA };
