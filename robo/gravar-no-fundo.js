// Gravar um arquivo de estado sem parar o programa (30/12/2026). O disco D: do servidor é mecânico: com um compactado grande sendo extraído, cada
// writeFileSync segurava o arquivador inteiro (17% do tempo só no acompanhamento). Uma gravação por vez; o que chegar no meio fica só o mais novo.
// Grava ao lado e troca no fim: o arquivo de verdade está sempre inteiro.
'use strict';
const fs = require('fs');

/** o: { arquivo, log }. gravar(texto ou Buffer) não espera; fim() espera a última; agora(texto) grava na hora e vence as que estão no ar. */
function criar(o) {
  const tmp = o.arquivo + '.novo';
  let proximo = null, andando = null, vez = 0;
  async function rodar() {
    while (proximo != null) {
      const t = proximo, minha = vez; proximo = null;
      try { await fs.promises.writeFile(tmp, t); if (minha === vez) fs.renameSync(tmp, o.arquivo); }
      catch (e) { try { fs.unlinkSync(tmp); } catch (x) { /* não chegou a nascer */ } o.log('não gravei ' + require('path').basename(o.arquivo) + ': ' + e.message); }
    }
    andando = null;
  }
  function gravar(texto) { proximo = texto; if (!andando) andando = rodar(); return andando; }
  function agora(texto) { vez++; proximo = null; fs.writeFileSync(o.arquivo + '.tmp', texto); fs.renameSync(o.arquivo + '.tmp', o.arquivo); }
  /** Desiste do que ainda não foi trocado (o arquivo vai ser apagado, ou outro o gravou). */
  function cancelar() { vez++; proximo = null; }
  return { gravar, agora, cancelar, fim: () => andando || Promise.resolve() };
}

module.exports = { criar };
