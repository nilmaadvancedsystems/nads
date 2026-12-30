// Testes do envio direto ao Drive (envio-direto.js), sem Drive e sem banco. Rode:  node teste-envio-direto.js
'use strict';
const http = require('http');
const D = require('./envio-direto');
let falhas = 0, total = 0;
function igual(nome, a, b) { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(a) + '\n        esperado: ' + JSON.stringify(b)); } }

(async () => {
  const existentes = new Set(["d'água.pdf", "d'água (2).pdf"]), arquivos = {};
  const driveFalso = { files: {
    list: async ({ q }) => { const n = /name = '(.*)' and trashed/.exec(q)[1].replace(/\\'/g, "'"); return { data: { files: existentes.has(n) ? [{ id: 'x' }] : [] } }; },
    generateIds: async () => ({ data: { ids: ['ID1'] } }),
    get: async ({ fileId }) => { const f = arquivos[fileId]; if (f === 'fora') throw Object.assign(new Error('fora do ar'), { code: 503 }); if (!f) throw Object.assign(new Error('não achei'), { code: 404 }); return { data: { id: fileId, size: String(f) } }; },
  } };
  igual('nome repetido ganha número', await D.nomeLivre(driveFalso, 'P', "d'água.pdf"), "d'água (3).pdf");
  igual('nome comprido não perde a extensão', (await D.nomeLivre(driveFalso, 'P', 'a'.repeat(150) + '.rar')).slice(-5), 'a.rar');

  // o pedido de verdade, com o cliente do Google contra um servidor local: a Origin e o tamanho chegam
  const { OAuth2Client } = require('google-auth-library');
  let visto = null;
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { visto = { origin: q.headers.origin, tam: q.headers['x-upload-content-length'], corpo: JSON.parse(b) }; r.setHeader('Location', 'https://google/subida'); r.end('{}'); }); });
  await new Promise(s => srv.listen(0, '127.0.0.1', s));
  const cliente = new OAuth2Client(); cliente.setCredentials({ access_token: 't', expiry_date: Date.now() + 36e5 });
  const aberto = await D.abrirEnvio({ drive: driveFalso, cliente, pastaId: 'P', nome: 'x.rar', tamanho: 8e9, origem: 'https://nilma-nads.web.app', url: 'http://127.0.0.1:' + srv.address().port + '/' });
  srv.close(); srv.closeAllConnections();
  igual('abre o envio com a origem do site, o tamanho, o id e a pasta', [aberto, visto], [{ subida: 'https://google/subida', fileId: 'ID1', nome: 'x.rar' }, { origin: 'https://nilma-nads.web.app', tam: '8000000000', corpo: { id: 'ID1', name: 'x.rar', parents: ['P'] } }]);

  igual('origens aceitas', ['https://nilma-nads.web.app', 'http://localhost:5173', 'https://localhost', 'https://nilma-nads.web.app.outro.com', 'https://outro.com', ''].map(x => D.ORIGENS.test(x)), [true, true, true, false, false, false]);

  let abre = async () => ({ headers: { location: 'https://google/s' } });
  const erros = [], envioDireto = D.criar({ log: () => {}, painel: { erro: (a, t) => erros.push(t), atividade: () => {} }, drive: () => driveFalso, cliente: () => ({ request: a => abre(a) }), apagarCampo: 'APAGAR',
    ehDoBanco: e => /^Extrato/.test(e.nome), pastaDe: async e => e.cliente || 'Enviados pelo nads', pastaDoCliente: async () => 'P' });
  const doc = campos => { const d = { status: 'pedindo', nome: 'a.rar', tamanho: 1000, competencia: '2026-12', cliente: '', codigo: '', origem: 'https://nilma-nads.web.app', criadoEm: new Date().toISOString(), ...campos }; let apagado = false; return { id: 'i' + Math.random(), ref: { update: async m => { Object.assign(d, m); }, delete: async () => { apagado = true; } }, data: () => d, apagado: () => apagado }; };
  const tratar = async campos => { const x = doc(campos); await envioDireto.tratar(x); return x.data(); };
  const ok = await tratar({ tamanho: 8e9 }), ok2 = await tratar({});
  igual('o nome de um envio que ainda sobe não vai para outro', ok2.nomeFinal, 'a (2).rar');
  igual('pedido grande: responde o endereço, a pasta e o nome', [ok.status, ok.subida, ok.pasta, ok.nomeFinal, ok.fileId], ['subindo', 'https://google/s', '2026-12/Enviados pelo nads', 'a.rar', 'ID1']);
  igual('extrato do mês: o caminho antigo', (await tratar({ nome: 'Extrato SICOOB 06-2026.pdf' })).status, 'pelobanco');
  igual('de outro site: o caminho antigo', (await tratar({ origem: 'https://outro.com' })).status, 'pelobanco');
  igual('acima de 10 GB: não', (await tratar({ tamanho: 10 * 1024 ** 3 + 1 })).erro, 'tamanho fora do limite');
  abre = async () => { throw new Error('Drive fora'); };
  igual('o Drive não abriu: pequeno vai pelo banco, grande dá erro', [(await tratar({})).status, (await tratar({ tamanho: 8e9 })).status], ['pelobanco', 'erro']);

  arquivos.INTEIRO = 1000; arquivos.MEIO = 400; arquivos.FORA = 'fora';
  const pronto = await tratar({ status: 'conferir', fileId: 'INTEIRO', subida: 'u', pasta: 'p' });
  igual('chegou inteiro: pronto e sem o endereço', [pronto.status, pronto.subida], ['pronto', 'APAGAR']);
  igual('incompleto, não chegou, e o Drive fora do ar (espera)', [(await tratar({ status: 'conferir', fileId: 'MEIO' })).status, (await tratar({ status: 'conferir', fileId: 'NADA' })).status, (await tratar({ status: 'conferir', fileId: 'FORA' })).status], ['erro', 'erro', 'conferir']);
  igual('o que não chegou aparece no painel', erros.length, 2);

  const velho = new Date(Date.now() - 25 * 36e5).toISOString();
  const limpar = async c => { const x = doc(c); await envioDireto.abandonado(x, Date.now()); return x.apagado() ? 'saiu' : x.data().status; };
  const doisDias = new Date(Date.now() - 49 * 36e5).toISOString();
  igual('limpeza: o pedido parado sai, o recente fica, o que sobe tem 2 dias, o que chegou vira pronto', [await limpar({ criadoEm: velho }), await limpar({ criadoEm: velho, status: 'pelobanco' }), await limpar({}), await limpar({ criadoEm: velho, status: 'subindo', fileId: 'NADA' }), await limpar({ criadoEm: doisDias, status: 'subindo', fileId: 'NADA' }), await limpar({ criadoEm: doisDias, status: 'subindo', fileId: 'INTEIRO' })], ['saiu', 'saiu', 'pedindo', 'subindo', 'erro', 'pronto']);
  console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes'); process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU com erro:', e.stack); process.exit(1); });
