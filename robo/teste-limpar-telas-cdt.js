// node teste-limpar-telas-cdt.js (sem rede; nomes e textos inventados)
const T = require('./limpar-telas-cdt');
const { eTelaDaCdt } = require('./certidoes');
let falhas = 0, total = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU', nome, JSON.stringify(a), JSON.stringify(b)); } };
const PDF = 'application/pdf', DIR = 'application/vnd.google-apps.folder';
const TELA = 'CDT emitida Situação: NEGATIVA BAIXAR CERTIDÃO', CERTIDAO = 'Certidão de Débitos Tributários Negativa';
function driveDeMentira(quebra) {
  const itens = [
    { id: 'p1', name: T.PASTA, mimeType: DIR }, { id: 'p2', name: T.PASTA, mimeType: DIR }, { id: 'p3', name: 'Telas da CDT', mimeType: DIR },
    { id: 'a', pai: 'p1', name: 'a.pdf', mimeType: PDF, texto: TELA }, { id: 'b', pai: 'p2', name: 'b.pdf', mimeType: PDF, texto: TELA },
    { id: 'c', pai: 'p2', name: 'c.pdf', mimeType: PDF, texto: CERTIDAO }, { id: 'd', pai: 'p3', name: 'd.pdf', mimeType: PDF, texto: TELA },
    { id: 'e', pai: 'estadual', name: 'e.pdf', mimeType: PDF, texto: CERTIDAO }];
  const fora = [];
  return { fora, files: {
    list: async ({ q, pageToken }) => {
      const pai = (/^'(\w+)' in parents/.exec(q) || [])[1];
      const l = itens.filter(i => !fora.includes(i.id) && (pai ? i.pai === pai : i.mimeType === DIR));
      const n = Number(pageToken || 0);
      return { data: { files: l.slice(n, n + 1), nextPageToken: n + 1 < l.length ? String(n + 1) : undefined } };
    },
    get: async ({ fileId }) => { if (quebra === fileId) throw new Error('caiu'); return { data: Buffer.from(itens.find(i => i.id === fileId).texto) }; },
    update: async ({ fileId, requestBody }) => { if (requestBody.trashed !== true) throw new Error('só a lixeira'); fora.push(fileId); return {}; } } };
}
const deps = { ler: async b => b.toString(), eTela: eTelaDaCdt };
function bancoDeMentira() { let d = null; return { ver: () => d, collection: () => ({ doc: () => ({ get: async () => ({ exists: !!d, data: () => d }), set: async x => { d = x; } }) }) }; }
(async () => {
  const d1 = driveDeMentira();
  igual('conta', await T.limparTelasDaCdt(d1, () => {}, deps), { telas: 2, ficaram: 1, pastas: 1, erros: 0 });
  igual('só as telas e a pasta vazia; a certidão e as outras pastas ficam', d1.fora, ['a', 'p1', 'b']);
  const db = bancoDeMentira(), d2 = driveDeMentira('a');
  igual('com erro, não marca como feito', [(await T.rodarUmaVez(db, d2, () => {}, deps)).erros, db.ver().feitoEm, d2.fora], [1, '', ['b']]);
  const d3 = driveDeMentira();
  await T.rodarUmaVez(db, d3, () => {}, deps);
  igual('feito: não roda de novo', [!!db.ver().feitoEm, await T.rodarUmaVez(db, d3, () => {}, deps)], [true, null]);
  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : 'ok: ' + total + ' testes da limpeza das telas da CDT');
  process.exit(falhas ? 1 : 0);
})();
