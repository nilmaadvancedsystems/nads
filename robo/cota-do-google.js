// A cota do Google Drive em ritmo constante (30/12/2026). O Google dá 325.000 unidades por minuto para cada conta: baixar um arquivo custa 200, mover ou
// renomear 50, listar uma pasta 100. A leitura e o mover do arquivador usam a mesma conta: sem ritmo, o robô gastava tudo em meio minuto, o Google recusava, e
// o castigo (parar, cair pela metade) derrubava os lotes seguintes de 13 para 47 e 92 s.
//
// Aqui cada pedido pega as unidades antes de sair. O mover passa na frente da leitura; a leitura que não couber pode ir pelo G: (leitura-pelo-google.js).
const PRECO = { ler: 200, mover: 50, listar: 100, ver: 5 };

/** o: { porMinuto (300000), folga (15000: o que pode sair de uma vez), agora } — porMinuto + folga fica abaixo dos 325.000 */
function criar(o) {
  o = o || {};
  const porMs = (o.porMinuto || 300000) / 60000, folga = o.folga || 15000, agora = o.agora || Date.now;
  let saldo = folga, em = agora(), relogio = null;
  const frente = [], fila = [];
  function encher() { const t = agora(); saldo = Math.min(folga, saldo + Math.max(0, t - em) * porMs); em = t; }
  function atender() {
    relogio = null; encher();
    for (const q of [frente, fila]) while (q.length && saldo >= q[0].n) { const x = q.shift(); saldo -= x.n; x.ok(); }
    const x = frente[0] || fila[0];
    if (x) relogio = setTimeout(atender, Math.max(5, Math.ceil((x.n - saldo) / porMs)));
  }
  /** Pega n se couber agora e não houver ninguém esperando. */
  function tentar(n) { encher(); if (frente.length || fila.length || saldo < n) return false; saldo -= n; return true; }
  /** Espera a vez. */
  function pegar(n, naFrente) { if (tentar(n)) return Promise.resolve(); return new Promise(ok => { (naFrente ? frente : fila).push({ n, ok }); if (naFrente && relogio) { clearTimeout(relogio); relogio = null; } if (!relogio) atender(); }); }
  /** Já gastou (as listas das pastas, que ninguém pode esperar): desconta, mesmo ficando devendo. */
  function gastar(n) { encher(); saldo -= n; }
  return { tentar, pegar, gastar, saldo: () => { encher(); return saldo; } };
}

module.exports = { criar, PRECO };
