// Recado que o cliente manda pela página dele ("Falar com o escritório").
//
// Ele grava em pedidosDoPortal; aqui, no PC do robô, o recado vira uma
// tarefa do office boy no nads (30/11/2026: a aba Solicitações saiu do
// Entregas; o dono: "coloca a função dela para se adaptar nas tarefas do app
// tarefas, quero que notifique para o office boy"). O "Buscar documento no
// cliente" também vira parada na Rota, ligada à tarefa: confirmada a parada,
// a tarefa se conclui (avisos-push.js). O office boy recebe aviso no celular,
// e o pedido original é apagado. A regra é do core (tarefaDoOfficeBoy.ts).
//
// Cuidados:
//   - o token diz de quem é: sem portal, ou com link já trocado, o recado é
//     descartado (não vira tarefa anônima);
//   - sem ninguém com o papel office_boy, o recado fica esperando (tenta de
//     novo a cada 30 min);
//   - o id da tarefa vem do recado: tentar de novo não cria outra;
//   - a coleção é pequena e esvazia sozinha, então o ouvinte custa quase nada.
const { ouvir } = require('./ouvinte');

const LINK_DO_NADS = 'https://nilma-nads.web.app/';

/** O código do cliente (o do ERP mora em codigoOrigem nos clientes do Entregas), ou null. */
function codigoDoCliente(c) {
  const bruto = c && c.codigoOrigem != null && String(c.codigoOrigem).trim() !== '' ? c.codigoOrigem : c && c.codigo;
  return bruto != null && String(bruto).trim() !== '' && Number.isFinite(Number(bruto)) ? Number(bruto) : null;
}

/** A tarefa (e a parada, quando é buscar documento) do recado. Função pura, pra testar sem rede. */
function tarefaDoPedido(P, pedido, cliente, officeBoy, numero, agora) {
  const em = (agora || new Date()).toISOString();
  const nome = String((cliente && (cliente.nomeFantasia || cliente.nome)) || 'cliente').slice(0, 120);
  const t = P.tarefaDoRecado({ id: pedido.id, assunto: pedido.assunto, texto: pedido.texto }, { codigo: codigoDoCliente(cliente), nome }, officeBoy, { numero, em });
  const campos = Object.assign({}, t, { pessoas: P.pessoasDaTarefa(t) });
  delete campos.id;
  let parada = null;
  if (P.recadoVaiParaARota(pedido.assunto) && cliente && cliente.id) {
    const rota = P.clienteDaRotaDoDocumento(cliente.id, cliente);
    const n = P.paradaDaTarefa({ titulo: t.titulo, descricao: t.descricao, clientes: t.clientes, prioridade: 'normal', prazo: '', prazoHora: '' }, 'buscar', [rota], { id: t.id, numero }, agora || new Date());
    parada = P.dadosDaEntregaNova(n, { email: 'robo', nome: 'Robô' }, em);
  }
  return { id: t.id, campos, parada, nome };
}

function iniciarPedidosDoPortal(db, log, avisos, core = () => require('./gerado/danfse')) {
  const tratando = new Set();

  async function tratar(doc) {
    if (tratando.has(doc.id)) return;
    tratando.add(doc.id);
    const pedido = doc.data() || {};
    try {
      const portal = await db.collection('portais').doc(String(pedido.token || '-')).get();
      if (!portal.exists) { await doc.ref.delete(); log('recado de link que não existe mais, descartado'); return; }
      const cs = await db.collection('clientes').doc(String(portal.data().clienteId || '-')).get();
      // link trocado depois do recado: não dá pra dizer de quem é
      if (!cs.exists || cs.data().portalToken !== pedido.token) {
        await doc.ref.delete();
        log('recado de link antigo, descartado');
        return;
      }
      const cliente = Object.assign({ id: cs.id }, cs.data());
      const P = core();
      const equipe = (await db.collection('usuarios').get()).docs.map(d => Object.assign({ uid: d.id }, d.data()));
      const officeBoy = P.officeBoyDaEquipe(equipe);
      if (!officeBoy) { log('recado do cliente esperando: ninguém com o papel office_boy'); return; }
      const ref = db.collection('nadsTarefasDelegadas').doc(P.idDaTarefaDoRecado(doc.id));
      let nome = cliente.nomeFantasia || cliente.nome || 'Cliente';
      if (!(await ref.get()).exists) {
        const ultima = await db.collection('nadsTarefasDelegadas').orderBy('numero', 'desc').limit(1).get();
        const numero = (Number(ultima.empty ? 0 : ultima.docs[0].get('numero')) || 0) + 1;
        const r = tarefaDoPedido(P, { id: doc.id, assunto: pedido.assunto, texto: pedido.texto }, cliente, officeBoy, numero);
        nome = r.nome;
        try { await ref.create(r.campos); } catch (err) { if (err.code !== 6) throw err; }
        if (r.parada) await db.collection('entregas').add(r.parada);
        log('recado do cliente virou a tarefa #' + numero + ' de ' + officeBoy.nome + ':', nome, '-', pedido.assunto);
      }
      await doc.ref.delete();
      if (avisos && avisos.enviarPara) {
        avisos.enviarPara([officeBoy.uid], 'Pedido de cliente', nome + ': ' + String(pedido.texto || '').slice(0, 80), 'pedido', LINK_DO_NADS)
          .catch(err => log('aviso do recado não saiu:', err.message));
      }
    } catch (err) {
      log('recado do cliente ficou esperando:', err.message);
    } finally { tratando.delete(doc.id); }
  }

  ouvir('recados da página do cliente', () => db.collection('pedidosDoPortal').limit(10), snap => {
    snap.docs.forEach(d => { tratar(d); });
  }, log);
  // o que ficou pra trás (banco fora do ar na hora, sem office boy) é tentado de novo
  setInterval(async () => {
    try { (await db.collection('pedidosDoPortal').limit(10).get()).docs.forEach(d => { tratar(d); }); } catch (e) {}
  }, 30 * 60 * 1000);
  log('recados da página do cliente: ligado (viram tarefa do office boy)');
}

module.exports = { tarefaDoPedido, codigoDoCliente, iniciarPedidosDoPortal };
