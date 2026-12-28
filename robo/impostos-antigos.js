// O valor das guias antigas que estão só em Documentos (28/12/2026; o dono, vendo o mês a mês da FITO só com o FGTS: "cade os
// das e tudo?"). O area-retroativo.js põe a guia antiga em Documentos, nunca em Guias (apareceria como vencida, a pagar); aqui
// ela é lida uma vez e o documento ganha `imposto` { tipo, tributo?, competencia, valor }, que a tela soma no mês a mês.
// impostoEm marca o que já foi lido (com ou sem guia dentro). A parcela de parcelamento não entra: é imposto de outro mês.
const DE_NOVO_MS = 12 * 60 * 60 * 1000;

/** O que vai no documento, a partir da guia lida; null = não é imposto do mês. */
function impostoDaGuia(g) {
  if (!g || g.parcelamento || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(g.competencia || '')) || !(Number(g.valor) > 0)) return null;
  return { tipo: g.tipo, ...(g.tributo ? { tributo: g.tributo } : {}), competencia: g.competencia, valor: g.valor };
}

/** partes (nos testes): { lerGuia(db, nome, buffer, codigo) } */
function criarImpostosAntigos(db, log, partes = {}) {
  const conferidos = new Map();   // token → quando
  return async function lerDoLink(token) {
    if (Date.now() - (conferidos.get(token) || 0) < DE_NOVO_MS) return 0;
    const lerGuia = partes.lerGuia || require('./envios-do-nads').guiaDoArquivoParaOCliente;
    const col = db.collection('areasCliente').doc(token).collection('documentos');
    let achados = 0, lidos = 0, falhas = 0;
    for (const d of (await col.where('antigo', '==', true).get()).docs) {
      const x = d.data();
      const codigo = (/^env-(\d+)-/.exec(d.id) || [])[1];
      if (x.tipo !== 'enviado' || x.doCliente === true || x.impostoEm || !codigo || !/\.pdf$/i.test(String(x.nome || ''))) continue;
      try {
        const pedacos = [];
        for (let n = 0; n < Number(x.partes || 0); n++) {
          const p = await col.doc(d.id + '~' + n).get();
          if (!p.exists) throw new Error('falta o pedaço ' + n);
          pedacos.push(Buffer.from(String(p.get('base64') || ''), 'base64'));
        }
        const imposto = impostoDaGuia(await lerGuia(db, x.nome, Buffer.concat(pedacos), codigo));
        await d.ref.update({ impostoEm: new Date().toISOString(), ...(imposto ? { imposto } : {}) });
        lidos++;
        if (imposto) achados++;
      } catch (e) { falhas++; log('Impostos antigos: um documento não foi lido -', e.message); }
    }
    conferidos.set(token, Date.now());
    if (lidos || falhas) log('Impostos antigos: ' + lidos + ' documento(s) lido(s), ' + achados + ' guia(s), ' + falhas + ' com erro');
    return achados;
  };
}

module.exports = { criarImpostosAntigos, impostoDaGuia };
