// Os PDFs das notas do SIEG (Vitor, 09/11/2026: "quero tambem que o sieg puxe as notas em pdf tambem"; os dois destinos: a
// pasta do Drive, junto dos XMLs, e o .zip do "Baixar XMLs"). O PDF sai do próprio XML, sem navegador (robo/gerado/danfse.js):
// a NF-e e a NFC-e pelo danfePdf.ts, a NFS-e do padrão nacional pela DANFSe do botão do nads.
// O CT-e não vai em PDF para o Drive (uma empresa tem mais de mil por mês). CF-e, evento e NFS-e de layout municipal não têm desenho no
// nads: ficam só no XML. Desde 28/12/2026 os PDFs do .zip que a pessoa baixa são feitos na tela (telas/fiscal/sieg/pdfsDoZip.ts).
// O nome da NF-e é o que o arquivador já conhece do download do portal: "<chave> - <RAZÃO DO EMITENTE>.pdf".
// Nunca derruba o pedido: nota que não deu entra em `falhas` e os XMLs seguem.

const limpo = t => String(t || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();

/** O XML é de um CT-e, pelo nome do arquivo? */
const ehCte = nome => /-cte\.xml$/i.test(nome);

/** O PDF de um XML: { nome, bytes }, ou null quando este tipo não tem desenho. */
async function pdfDoXml(a, g) {
  if (/-nfe\.xml$/i.test(a.nome)) {
    const d = g.danfeDoXml(a.xml);
    if (!d || !d.chave) return null;
    return { nome: d.chave + (limpo(d.emitente.nome) ? ' - ' + limpo(d.emitente.nome) : '') + '.pdf', bytes: await g.desenharDanfe(a.xml) };
  }
  if (ehCte(a.nome)) return { nome: a.nome.replace(/-cte\.xml$/i, '.pdf'), bytes: await g.desenharDacte(a.xml) };
  if (/^nfse-/i.test(a.nome) && /<(?:\w+:)?infNFSe[\s>]/.test(a.xml)) return { nome: a.nome.replace(/\.xml$/i, '.pdf'), bytes: await g.pdfDaDanfse(a.xml) };
  return null;
}

/**
 * Os PDFs destes XMLs ([{ nome, xml }]). Devolve { pdfs: [{ de (nome do XML), nome, dados (Buffer) }], falhas: [{ nome, motivo }] }.
 * aoAndar(feitos, total), se vier, é chamado a cada nota.
 */
async function pdfsDasNotas(arquivos, aoAndar) {
  const g = require('./gerado/danfse');
  const pdfs = [];
  const falhas = [];
  let feitos = 0;
  for (const a of arquivos) {
    try {
      const p = await pdfDoXml(a, g);
      if (p) pdfs.push({ de: a.nome, nome: p.nome, dados: Buffer.from(p.bytes) });
    } catch (err) { falhas.push({ nome: a.nome, motivo: (err && err.message) || String(err) }); }
    feitos++;
    if (aoAndar) await aoAndar(feitos, arquivos.length);
    // de tempos em tempos larga a vez: o mesmo processo cuida dos outros pedidos
    if (feitos % 20 === 0) await new Promise(r => setImmediate(r));
  }
  return { pdfs, falhas };
}

module.exports = { ehCte, pdfsDasNotas };
