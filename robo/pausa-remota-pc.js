// O Pausar e o Play do robô do PC pela Central e pela barra do nads (10/12/2026, o Vitor: "olha eu mexendo e o robô interrompendo,
// cadê a fila do pause que eu pedi"). A tela grava um comando em robosComandos com a máquina deste PC (pc-vitor) e a ação
// 'pausar' ou 'retomar' (a regra deixa só essas duas para o PC); o robô faz o mesmo que o Pausar e o Continuar da barra do PC:
// pausado, o roteiro para no mesmo campo e nenhum pedido começa (ficam na fila com o cronômetro zerado, "pausado pelo Vitor").
// O estado da pausa vai para robo/alterdata.maquinas.<pc>.pausado, que as telas mostram.
const os = require('os');
const { PLAY_PARADO } = require('./play-quando-parado');

const VALIDADE_MS = 5 * 60 * 1000;     // comando mais velho que isso não vale (o PC estava desligado quando chegou)

function ligarPausaRemota({ db, onde, controle, log }) {
  const estadoDoc = db.collection('robo').doc('alterdata');
  let publicado = null;
  async function publicar() {
    let e = null;
    try { e = controle.estado(); } catch (err) { return; }
    const v = { pausado: !!e.pausado, motivo: e.pausado ? String(e.motivo || (e.rodando && e.rodando.volte) || 'Pausado') : '' };
    const chave = JSON.stringify(v);
    if (chave === publicado) return;
    publicado = chave;
    await estadoDoc.set({ maquinas: { [onde]: { pausado: v.pausado, pausadoMotivo: v.motivo, pausadoEm: new Date().toISOString() } } }, { merge: true })
      .catch(() => { publicado = null; });
  }
  setInterval(() => { void publicar(); }, 3000).unref();
  void publicar();

  const responder = (ref, status, mensagem) => db.runTransaction(async t => {
    const s = await t.get(ref);
    if (s.exists && (s.data() || {}).status === 'pendente') t.update(ref, { status, mensagem: String(mensagem).slice(0, 300), respondidoEm: new Date().toISOString(), host: os.hostname() });
  }).catch(err => log('pausa remota: não respondi o comando', ref.id, '-', err.message));

  return db.collection('robosComandos').where('maquina', '==', onde).where('status', '==', 'pendente').onSnapshot(snap => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') continue;
      const d = ch.doc.data() || {};
      const em = Date.parse(String(d.em || ''));
      if (!(em > Date.now() - VALIDADE_MS)) { void responder(ch.doc.ref, 'recusado', 'O comando chegou atrasado (mais de 5 min); mande de novo.'); continue; }
      if (d.acao === 'pausar') {
        controle.pausar();
        log('pausa remota: pausado por ' + (d.porNome || '?') + ' (Central/nads)');
        void responder(ch.doc.ref, 'feito', 'Robô do PC pausado: nenhum pedido começa até o play.');
      } else if (d.acao === 'retomar' && d.rotulo === PLAY_PARADO) {
        const ok = controle.continuarQuandoParado && controle.continuarQuandoParado();
        if (ok) log('pausa remota: play com 60 s sem mexer, pedido por ' + (d.porNome || '?'));
        void responder(ch.doc.ref, ok ? 'feito' : 'recusado', ok ? 'O robô do PC volta sozinho com 60 s sem ninguém mexer.' : 'Este robô não dá play sozinho.');
      } else if (d.acao === 'retomar') {
        controle.continuar();
        log('pausa remota: play de ' + (d.porNome || '?') + ' (Central/nads)');
        void responder(ch.doc.ref, 'feito', 'Robô do PC continuando.');
      } else {
        void responder(ch.doc.ref, 'recusado', 'O robô do PC só aceita pausar e retomar por aqui.');
      }
      setTimeout(() => { void publicar(); }, 500);
    }
  }, err => log('pausa remota: não consegui ouvir os comandos -', err.message));
}

module.exports = { ligarPausaRemota };
