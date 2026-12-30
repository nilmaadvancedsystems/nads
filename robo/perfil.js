// O raio-X do processador do robô, só a pedido (30/12/2026): criar o arquivo <pasta>\perfil.pedido faz o robô gravar 30 s em
// <pasta>\perfil-<hora>.cpuprofile, com o nome das funções e o tempo de cada uma (nenhum dado de cliente). Sem o pedido, custa um olhar no disco a cada 5 s.
// Serve para achar o que segura o arquivador: por SSH não dá para abrir o depurador (outra sessão do Windows).
'use strict';
const fs = require('fs');
const path = require('path');

/** o: { pasta, log, ms (30000), aCadaMs (5000) }. Devolve o parar. */
function iniciar(o) {
  const pedido = path.join(o.pasta, 'perfil.pedido');
  let gravando = false;
  async function olhar() {
    if (gravando) return null;
    try { await fs.promises.unlink(pedido); } catch (e) { return null; }   // não há pedido
    gravando = true;
    const s = new (require('inspector').Session)();
    const chamar = (metodo, dados) => new Promise((sim, nao) => s.post(metodo, dados || {}, (e, r) => (e ? nao(e) : sim(r))));
    try {
      s.connect();
      await chamar('Profiler.enable');
      await chamar('Profiler.setSamplingInterval', { interval: 2000 });
      await chamar('Profiler.start');
      await new Promise(r => setTimeout(r, o.ms || 30000));
      const { profile } = await chamar('Profiler.stop');
      const arq = path.join(o.pasta, 'perfil-' + new Date().toISOString().replace(/[:.]/g, '-') + '.cpuprofile');
      await fs.promises.writeFile(arq, JSON.stringify(profile));
      o.log('raio-X do processador gravado: ' + arq);
      return arq;
    } catch (e) { o.log('raio-X do processador: ' + e.message); return null; } finally { try { s.disconnect(); } catch (e) { /* segue */ } gravando = false; }
  }
  const t = setInterval(() => { void olhar(); }, o.aCadaMs || 5000);
  if (t.unref) t.unref();
  return () => clearInterval(t);
}

module.exports = { iniciar };
