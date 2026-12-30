// node teste-limpar-telas-cdt.js (sem rede; nomes e textos inventados)
const T = require('./limpar-telas-cdt');
const { eTelaDaCdt } = require('./certidoes');
let falhas = 0, total = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU', nome, JSON.stringify(a), JSON.stringify(b)); } };
const fs = require('fs'), os = require('os'), path = require('path');
const TELA = 'CDT emitida Situação: NEGATIVA BAIXAR CERTIDÃO', CERTIDAO = 'Certidão de Débitos Tributários Negativa';
const SUB = ['SOCIETÁRIO', 'CERTIDÕES', 'ESTADUAL'];
/** Um Drive de mentira no disco: 3 clientes (só a tela; a tela e uma certidão; a certidão fora da pasta das telas). */
function disco() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cdt-'));
  const grava = (partes, t) => { const p = path.join(d, ...partes); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
  grava(['2026', '1 - A', ...SUB, T.PASTA, 'a.pdf'], TELA); grava(['2026', '2 - B', ...SUB, T.PASTA, 'b.pdf'], TELA);
  grava(['2026', '2 - B', ...SUB, T.PASTA, 'c.pdf'], CERTIDAO); grava(['2026', '3 - C', ...SUB, 'e.pdf'], CERTIDAO);
  return d;
}
const tem = (d, ...p) => fs.existsSync(path.join(d, ...p));
const op = { ler: async b => b.toString(), dia: '29-12-2026' };
function bancoDeMentira(d = null) { return { ver: () => d, collection: () => ({ doc: () => ({ get: async () => ({ exists: !!d, data: () => d }), set: async x => { d = x; } }) }) }; }
(async () => {
  igual('a mesma pergunta das certidões', [TELA, CERTIDAO, ''].map(t => T.eTela(t) === eTelaDaCdt(t)), [true, true, true]);
  const d1 = disco();
  igual('conta', await T.limparTelasDaCdt(d1, () => {}, op), { clientes: 3, telas: 2, ficaram: 1, pastas: 1, erros: 0 });
  const Q = ['_QUARENTENA ARQUIVADOR', '29-12-2026', T.PASTA, '2026'];
  igual('as telas vão para a quarentena; a pasta vazia sai; as certidões ficam', [tem(d1, ...Q, '1 - A', 'a.pdf'), tem(d1, ...Q, '2 - B', 'b.pdf'), tem(d1, '2026', '1 - A', ...SUB, T.PASTA), tem(d1, '2026', '2 - B', ...SUB, T.PASTA, 'c.pdf'), tem(d1, '2026', '3 - C', ...SUB, 'e.pdf')], [true, true, false, true, true]);
  // o que a nuvem gravou em 29/12 (nenhuma tela) não vale como feito; com erro também não
  const db = bancoDeMentira({ telas: 0, ficaram: 110, feitoEm: 'x' }), d2 = disco();
  let quebrou = false;
  await T.rodarUmaVez(db, d2, () => {}, Object.assign({}, op, { ler: async b => { if (!quebrou) { quebrou = true; throw new Error('caiu'); } return b.toString(); } }));
  igual('com erro, não marca como feito', [db.ver().erros, db.ver().feitoEm, db.ver().telas], [1, '', 1]);
  await T.rodarUmaVez(db, d2, () => {}, op);
  igual('a segunda termina e soma; depois não roda mais', [!!db.ver().feitoEm, db.ver().telas, await T.rodarUmaVez(db, d2, () => {}, op)], [true, 2, null]);
  const vazio = fs.mkdtempSync(path.join(os.tmpdir(), 'cdt-'));
  igual('o G: montando não vale como feito', await T.rodarUmaVez(bancoDeMentira(), vazio, () => {}, op).catch(e => e.message), 'nenhuma pasta de cliente abriu');
  for (const d of [d1, d2, vazio]) fs.rmSync(d, { recursive: true, force: true });
  // um PDF de verdade, com o texto da tela: o leitor usado na nuvem tem de reconhecer
  const linhas = ['CDT emitida', 'Situacao: NEGATIVA', 'BAIXAR CERTIDAO'].map((t, i) => 'BT /F1 12 Tf 50 ' + (700 - i * 20) + ' Td (' + t + ') Tj ET').join('\n');
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', '<</Length ' + linhas.length + '>>\nstream\n' + linhas + '\nendstream', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let pdf = '%PDF-1.4\n'; const pos = [];
  objs.forEach((o, i) => { pos.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = pdf.length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF';
  const lido = await T.lerTexto(Buffer.from(pdf, 'latin1'));
  igual('o leitor de verdade devolve texto, e a tela é reconhecida', [typeof lido, eTelaDaCdt(lido)], ['string', true]);
  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : 'ok: ' + total + ' testes da limpeza das telas da CDT');
  process.exit(falhas ? 1 : 0);
})();
