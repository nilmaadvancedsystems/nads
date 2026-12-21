// Um robô do NILMA-SERVER num processo próprio (Vitor, 04/11/2026: "o fgts puxando, ai vem uma requisição do contabil
// rodando simultaneo, ai vem outra requisição do sieg e quero que todas funcione junto, sem fila"). O arquivador mexe no
// G: (o Drive em "transmitir") com operações que param o processo inteiro enquanto o Drive responde; o SIEG e o FGTS no
// mesmo processo ficavam parados junto. Aqui cada um tem o seu processo, o seu acesso ao banco e o seu ritmo.
//
// Quem liga: o arquivador (satelites.js), com o canal do child_process. O painel vai para o pai (painel.js, modo
// satélite). Se o pai sair (atualização, queda), este sai junto: o pai liga de novo quando voltar, e nunca ficam dois.
//   node robo-modulo.js sieg | fgts | alterdata | pgdas | certidoes
'use strict';
const fs = require('fs');
const path = require('path');

const qual = String(process.argv[2] || '');
const MODULOS = {
  sieg: (db, log) => require('./sieg').iniciarSieg({ db, log }),
  fgts: (db, log) => require('./fgts-claude').iniciarFgtsPeloClaude(db, log, { semClaude: true }),
  // o balancete e o razão do Alterdata Contábil aberto e logado neste servidor (04/11/2026: "isso tem que rodar no servidor")
  alterdata: (db, log) => require('./alterdata').iniciarAlterdata(db, log),
  // o extrato do PGDAS-D no e-CAC, só das 23h às 8h (25/11/2026, o faturamento fiel do Simples)
  pgdas: (db, log) => require('./ecac-pgdas').iniciarPgdas(db, log),
  // as certidões pelos portais (27/11/2026; a municipal de Taiobeiras primeiro)
  certidoes: (db, log) => require('./certidoes').iniciarCertidoes(db, log),
  // o balancete e o razão do SCI lendo o Firebird direto (02/12/2026; só o banco, sem abrir o programa SCI)
  'sci-banco': (db, log) => require('./sci-banco').iniciarSciBanco(db, log),
  // só para o teste (teste-satelites.js): marca o tempo a cada 200 ms e fala com o painel; com ECO_OCUPADO_MS, fica
  // "trabalhando" esse tempo depois de ligar (teste-reinicio.js: o pai espera ele terminar antes de sair)
  eco: (db, log) => {
    const p = require('./painel'); p.modulo('eco', 'Eco', true, 'teste'); p.atividade('robo', 'eco ligou'); setInterval(() => log('tique', Date.now()), 200);
    const ms = Number(process.env.ECO_OCUPADO_MS) || 0;
    if (ms) { p.fazendo('eco', 'Eco trabalhando'); setTimeout(() => { p.fazendo('eco', null); log('eco terminou o trabalho'); }, ms); }
  },
};
if (!MODULOS[qual]) { console.error('robo-modulo: qual módulo? (' + Object.keys(MODULOS).join(', ') + ')'); process.exit(2); }

const log = (...m) => console.log(new Date().toLocaleString('pt-BR'), '[' + qual + ']', ...m);

// ---------- um só por módulo ----------
const TRAVA = path.join(__dirname, 'robo-' + qual + '.lock');
try {
  const pid = parseInt(fs.readFileSync(TRAVA, 'utf8'), 10);
  if (pid && pid !== process.pid) { if (require('./trava').roboVivo(pid)) { log('já existe um robô do ' + qual + ' rodando (processo ' + pid + ')'); process.exit(3); } }
} catch (e) { /* sem trava */ }
fs.writeFileSync(TRAVA, String(process.pid));
process.on('exit', () => { try { if (parseInt(fs.readFileSync(TRAVA, 'utf8'), 10) === process.pid) fs.unlinkSync(TRAVA); } catch (e) { /* segue */ } });

// sair com calma (07/11/2026, ocupado.js): o pai pede ({ sair }) quando vai atualizar; este para de pegar pedido novo,
// termina o que está fazendo (até o limite) e sai. O pai espera.
const ocupado = require('./ocupado');
ocupado.iniciar({ nome: qual, log, sair: () => setTimeout(() => process.exit(0), 300) });
process.on('message', msg => {
  if (msg && msg.sair) void ocupado.pedirParada(msg.sair);
  // a pausa da Central dos robôs (10/11/2026): este módulo não pega pedido novo; o que está no meio termina
  if (msg && typeof msg.pausa === 'boolean') { require('./pausa-local').definir(qual, msg.pausa); log(msg.pausa ? 'pausado pela Central dos robôs' : 'retomado pela Central dos robôs'); }
});

// o pai saiu: este sai também (o próximo arquivador liga outro)
process.on('disconnect', () => { log('o arquivador saiu; saindo junto'); setTimeout(() => process.exit(0), 500); });
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
process.on('unhandledRejection', err => log('erro não tratado (segui rodando):', err && err.message ? err.message : String(err)));

const db = qual === 'eco' ? null : require('./firestore-client').getDb('entregas-2e5e2');
// o freio de consumo do banco (07/11/2026, consumo.js): aqui o processo é um módulo só, então ele é a tarefa (pausável)
if (db) require('./consumo').instalar(db, { log, tarefa: qual });
// a pausa guardada ANTES de ligar (21/12/2026: o Alterdata pausado entrava no Contábil a cada reinício, porque a pausa da
// Central chegava depois da primeira conferência). Os módulos daqui são do NILMA-SERVER (a máquina 'servidor' da Central).
// Sem conseguir ler (3 tentativas), liga como antes: a Central manda a pausa quando ler.
async function pausaGuardada() {
  if (!db) return;
  const pausa = require('./pausa-local');
  for (let i = 1; i <= 3; i++) {
    try {
      const lido = db.collection('robosMaquinas').doc('servidor').get();
      const s = await Promise.race([lido, new Promise((_, nao) => setTimeout(() => nao(new Error('passou de 15 s')), 15000))]);
      if (pausa.pausadoNasGuardadas(s.exists ? (s.data() || {}).pausados : null, qual)) { pausa.definir(qual, true); log('começa pausado (a pausa guardada na Central dos robôs)'); }
      return;
    } catch (err) {
      if (i === 3) log('não consegui ler a pausa guardada (ligo e espero a Central):', err.message);
    }
  }
}
pausaGuardada().finally(() => {
  try { MODULOS[qual](db, log); log('ligado num processo próprio (' + process.pid + ')'); }
  catch (err) { log(qual + ' não ligou:', err.message); require('./painel').modulo(qual, require('./satelites').NOMES[qual] || qual, false, err.message); }
});
