// O arquivo da equipe para o cliente (gravarParaOCliente, no envios-do-nads.js): o nome que volta é o que está no Drive, também
// quando o mesmo arquivo já estava lá como "Balancete (2).pdf". Com o nome pedido, a Área trocava o conteúdo do "Balancete.pdf".
// Drive e banco imitados: node teste-envio-ao-cliente.js
const assert = require('assert');
const Module = require('module');
process.env.USAR_DRIVE_API = '1';
let resposta;
const fakeDA = {
  garantirPasta: async (drive, pai, nome) => pai + '/' + nome,
  salvarArquivoComId: async () => resposta,
  salvarArquivo: async () => (resposta.jaEstava ? null : resposta.nome),
};
const orig = Module._load;
Module._load = function (req) { if (/drive-arquivos/.test(req)) return fakeDA; if (/^googleapis$|^firebase-admin|gmail-client|download-attachments|anexos-de-notificacao|\/painel$|\/ouvinte$/.test(req)) return {}; return orig.apply(this, arguments); };
const { gravarParaOCliente } = require('./envios-do-nads');

const raiz = { clientes: [{ codigo: 9101, id: 'cli', nome: 'EMPRESA TESTE', nomePasta: '9101 - EMPRESA TESTE' }] };
const db = { collection: () => ({ doc: id => ({ get: async () => ({ data: () => (id === 'raiz' ? raiz : { partes: 0 }) }) }) }) };
const gravar = () => gravarParaOCliente(db, {}, { codigo: '9101' }, { nome: 'Balancete.pdf', buffer: Buffer.from('novo') }, 'contabil');
(async () => {
  resposta = { id: 'F1', nome: 'Balancete.pdf', jaEstava: false };
  let r = await gravar();
  assert.deepStrictEqual([r.nomeFinal, r.jaEstava], ['Balancete.pdf', false]);
  resposta = { id: 'F2', nome: 'Balancete (2).pdf', jaEstava: true };
  r = await gravar();
  assert.deepStrictEqual([r.nomeFinal, r.jaEstava], ['Balancete (2).pdf', true]);
  console.log('ok envio ao cliente');
  process.exit(0);
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
