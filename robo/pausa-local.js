// A pausa dos robôs de fila, dentro de cada processo (10/11/2026). A Central dos robôs manda pausar (robo/central.js, no
// processo principal da máquina); no NILMA-SERVER o FGTS, o SIEG e o Alterdata rodam em processos próprios (robo-modulo.js)
// e o recado chega pelo canal do satelites.js. Cada fila olha aqui antes de pegar o próximo pedido: pausado, não pega
// nada novo e o que está no meio termina. Quem guarda a pausa (e a hora de voltar) é a central, em robosMaquinas.
'use strict';

const pausados = new Set();
const aoRetomar = new Map();   // robo -> função que põe a fila para andar de novo

const estaPausado = robo => pausados.has(String(robo));

/** Liga ou desliga a pausa de um robô neste processo; ao retomar, acorda a fila dele. */
function definir(robo, pausar) {
  const r = String(robo);
  const antes = pausados.has(r);
  if (pausar) pausados.add(r); else pausados.delete(r);
  if (antes && !pausar) {
    const f = aoRetomar.get(r);
    if (f) { try { f(); } catch (e) { /* a fila olha de novo no próximo pedido */ } }
  }
}

/** Quem põe a fila para andar quando o robô é retomado. */
function quandoRetomar(robo, f) { if (typeof f === 'function') aoRetomar.set(String(robo), f); }

/**
 * Começa pausado? (21/12/2026, o dono: "o robo fica logando infinito" no Contábil do servidor.) O módulo conferia o Contábil
 * logo ao ligar e a pausa da Central só chegava depois, quando ela terminava de ler as pausas guardadas: em cada reinício
 * (cada atualização do robô) o Alterdata pausado se achava solto, via o Contábil fechado e entrava. Aqui o módulo olha
 * sozinho o mapa robosMaquinas/{maquina}.pausados ({ robo: { por, em, ate } }) antes de ligar; a pausa com a hora de
 * voltar já passada não vale (a Central a tira).
 */
function pausadoNasGuardadas(pausados, robo, agora = Date.now()) {
  const p = pausados && typeof pausados === 'object' ? pausados[String(robo)] : null;
  if (!p) return false;
  const ate = Date.parse(String(p.ate || ''));
  return !(Number.isFinite(ate) && ate <= agora);
}

module.exports = { estaPausado, definir, quandoRetomar, pausadoNasGuardadas };
