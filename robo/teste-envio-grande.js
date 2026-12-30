// Teste do envio grande do nads (30/12/2026, o Vitor: "para caber tbm uns 200mb"; envios-do-nads.js, gravarEnvioGrande): um
// arquivo de 200 MB passa do banco para o Drive num banco e num Drive de mentira, sem nada na memória além de poucos
// pedaços. Nada vai para o Firestore nem para o Drive de verdade. Rode antes de publicar:  node teste-envio-grande.js
//   - os pedaços saem de um gerador (o mesmo conteúdo que a tela mandaria, de 900 KB em 900 KB), nunca guardados;
//   - o "Drive" é o protocolo do envio retomável (o enviarArquivoRetomavel de verdade, do drive-arquivos.js) contra um
//     servidor falso que confere a sequência dos bytes e faz a conta do md5;
//   - a memória do processo é medida durante a passagem.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const en = require('./envios-do-nads');
const da = require('./drive-arquivos.js');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
function certo(nome, condicao, detalhe) { igual(nome + (condicao ? '' : ' (' + detalhe + ')'), !!condicao, true); }

const PARTE = 900 * 1024;   // o TAMANHO_DA_PARTE do core
const MB = 1024 * 1024;

// ---------- as funções puras ----------
igual('50 MB não vai pelo disco', en.envioGrande({ tamanho: 50 * MB }), false);
igual('50 MB e 1 byte vai pelo disco', en.envioGrande({ tamanho: 50 * MB + 1 }), true);
const base = { nome: 'C:\\pasta\\backup.zip', competencia: '2026-12', tamanho: 200 * MB, partes: Math.ceil(200 * MB / PARTE), cliente: '', codigo: '' };
igual('200 MB em 228 partes passa', en.conferirEnvioGrande(base), { nome: 'backup.zip', competencia: '2026-12', partes: 228, tamanho: 200 * MB });
igual('passou de 200 MB', en.conferirEnvioGrande(Object.assign({}, base, { tamanho: 200 * MB + 1 })).erro, 'passa de 200 MB');
igual('partes demais', en.conferirEnvioGrande(Object.assign({}, base, { partes: 241 })).erro, 'quantidade de partes inválida');
igual('competência inválida', en.conferirEnvioGrande(Object.assign({}, base, { competencia: '2026-13' })).erro, 'competência inválida');
igual('o Mandei do cliente não vai pelo disco', en.conferirEnvioGrande(Object.assign({}, base, { criadoPorUid: 'mandei' })).erro, 'passa de 50 MB');
igual('o anexo de notificação continua até 50 MB', en.conferirEnvioGrande(Object.assign({}, base, { anexoDe: { colecao: 'nadsAvisos', id: 'x' } })).erro, 'passa de 50 MB');
igual('o arquivo para o cliente continua até 50 MB', en.conferirEnvioGrande(Object.assign({}, base, { cliente: '@area-do-cliente/fiscal' })).erro, 'passa de 50 MB');

// ---------- o arquivo de mentira: cada pedaço sai da conta, nunca fica guardado ----------
function pedaco(n, tamanho) {
  const de = n * PARTE;
  const b = Buffer.alloc(Math.min(PARTE, tamanho - de), n % 251);
  b.writeUInt32LE(n, 0);
  return b;
}
function md5Esperado(tamanho) {
  const h = crypto.createHash('md5');
  for (let n = 0; n * PARTE < tamanho; n++) h.update(pedaco(n, tamanho));
  return h.digest('hex');
}

// a memória dos pedaços em uso (arrayBuffers), medida a cada leitura do banco e a cada pedido ao Drive. Não é o rss: no Mac o
// rss não devolve o que já foi liberado e cresce com o arquivo mesmo sem nada guardado; o que derruba a máquina de 1 GB é
// o que fica em uso de verdade
let pico = 0;
const emUso = () => process.memoryUsage().arrayBuffers;
const medir = () => { pico = Math.max(pico, emUso()); };
// a rede de verdade devolve a vez ao Node entre um pedido e outro (é quando ele libera a memória dos pedaços já gravados)
const rede = () => new Promise(ok => setImmediate(ok));

// o mesmo arquivo de mentira do teste da tela (apps/web/…/dados/drive.firestore.test.ts, MD5_DOS_200_MB): o que a tela manda
// é o que o robô recebe
igual('o arquivo de 200 MB deste teste é o mesmo do teste da tela', md5Esperado(200 * MB), '3d78175d296fb22e277cd62b0f8263ac');

/** O banco de mentira: o documento do envio e os pedaços gerados na hora. o.falta: um pedaço que não chegou. */
function bancoFalso(envio, o) {
  o = o || {};
  const estado = { atualizacoes: [], apagadas: 0, lidasDeUmaVez: 0, selects: 0, leuTudo: false };
  const tamanho = envio.tamanho;
  const partes = Math.ceil(tamanho / PARTE);
  const docDaParte = n => ({
    id: String(n),
    exists: n < partes && n !== o.falta,
    get: campo => (campo === 'dados' ? pedaco(n, tamanho) : undefined),
    ref: { delete: async () => { estado.apagadas++; } },
  });
  const colecao = {
    doc: id => ({ id, _n: Number(id) }),
    // sem select(), o robô traria os 200 MB só para apagar
    get: async () => { estado.leuTudo = true; return { docs: Array.from({ length: partes }, (_, n) => docDaParte(n)) }; },
    select: () => ({ get: async () => { estado.selects++; return { docs: Array.from({ length: partes }, (_, n) => ({ id: String(n), ref: { delete: async () => { estado.apagadas++; } } })) }; } }),
  };
  const ref = {
    id: 'envio1',
    collection: () => colecao,
    update: async dados => { estado.atualizacoes.push(dados); },
    firestore: { getAll: async (...refs) => { await rede(); medir(); estado.lidasDeUmaVez = Math.max(estado.lidasDeUmaVez, refs.length); return refs.map(r => docDaParte(r._n)); } },
  };
  // o cadastro dos clientes: sem ele, fica o nome que veio da tela
  const db = { collection: () => ({ where: () => ({ get: async () => { throw new Error('sem cadastro no teste'); } }), get: async () => { throw new Error('sem cadastro no teste'); } }) };
  return { db, doc: { id: 'envio1', ref, data: () => envio }, estado };
}

/** O Drive de mentira: as pastas (files.list/create) e o servidor do envio retomável. */
function driveFalso(o) {
  o = o || {};
  const e = { hash: crypto.createHash('md5'), bytes: 0, pedidos: 0, maiorPedido: 0, nome: '', criadas: [], aberto: false, fim: false };
  const drive = {
    files: {
      list: async p => ({ data: { files: (o.existentes || []).filter(f => p.q.includes("name = '" + f.name + "'")) } }),
      create: async p => { e.criadas.push(p.requestBody.name); return { data: { id: 'pasta-' + e.criadas.length, name: p.requestBody.name } }; },
    },
  };
  const cliente = {
    request: async req => {
      await rede();
      medir();
      if (req.method === 'POST') {
        e.aberto = true; e.nome = req.data.name; e.anunciado = Number(req.headers['X-Upload-Content-Length']);
        return { status: 200, headers: { location: 'https://drive.falso/sessao' }, data: {} };
      }
      const faixa = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(req.headers['Content-Range'] || '');
      if (!faixa) return { status: 308, headers: e.bytes ? { range: 'bytes=0-' + (e.bytes - 1) } : {}, data: {} };
      const [de, ate, de_quanto] = [Number(faixa[1]), Number(faixa[2]), Number(faixa[3])];
      if (de !== e.bytes) throw new Error('pedaço fora de ordem: esperava ' + e.bytes + ', veio ' + de);
      if (req.data.length !== ate - de + 1) throw new Error('tamanho do pedaço diferente do anunciado');
      e.pedidos++; e.maiorPedido = Math.max(e.maiorPedido, req.data.length);
      e.hash.update(req.data); e.bytes += req.data.length;
      if (e.bytes === de_quanto) { e.fim = true; return { status: 200, headers: {}, data: { id: 'arquivo-novo' } }; }
      return { status: 308, headers: { range: 'bytes=0-' + (e.bytes - 1) }, data: {} };
    },
  };
  return { drive, cliente, e };
}

(async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-envio-grande-'));
  const log = () => {};
  process.env.DRIVE_PASTA_ID = 'raiz-de-teste';
  try {
    // ---------- 200 MB pela nuvem (a API do Drive, em partes) ----------
    {
      const envio = Object.assign({}, base, { cliente: 'TORNEARIA', codigo: '58', criadoPor: 'Vitor', criadoPorUid: 'u1' });
      const b = bancoFalso(envio);
      const d = driveFalso();
      const antes = emUso();
      pico = antes;
      const t0 = Date.now();
      await en.gravarEnvioGrande({ db: b.db, doc: b.doc, envio, log, apagarPartes: en.apagarPartes, pastaDosGrandes: path.join(pasta, 'grandes'), usarDriveApi: true, drive: d.drive,
        enviarAoDrive: x => da.enviarArquivoRetomavel(Object.assign({}, x, { cliente: d.cliente })) });
      medir();
      const fim = b.estado.atualizacoes[b.estado.atualizacoes.length - 1];
      igual('nuvem: terminou pronto, na pasta do mês e do cliente', [fim.status, fim.pasta, fim.nomeFinal, fim.jaEstava], ['pronto', '2026-12/TORNEARIA', 'backup.zip', false]);
      igual('nuvem: passou por gravando', b.estado.atualizacoes[0].status, 'gravando');
      igual('nuvem: o Drive recebeu os 200 MB inteiros', [d.e.bytes, d.e.anunciado, d.e.fim, d.e.nome], [200 * MB, 200 * MB, true, 'backup.zip']);
      igual('nuvem: o conteúdo que chegou ao Drive é o que a tela mandou (md5)', d.e.hash.digest('hex'), md5Esperado(200 * MB));
      igual('nuvem: em partes de 8 MB', [d.e.pedidos, d.e.maiorPedido], [25, 8 * MB]);
      igual('nuvem: as pastas do mês e do cliente foram criadas', d.e.criadas, ['2026-12', 'TORNEARIA']);
      igual('nuvem: leu do banco 8 pedaços de cada vez e nunca todos', [b.estado.lidasDeUmaVez, b.estado.leuTudo], [8, false]);
      igual('nuvem: apagou os 228 pedaços do banco', b.estado.apagadas, 228);
      igual('nuvem: não sobrou arquivo no disco', fs.readdirSync(path.join(pasta, 'grandes')), []);
      const cresceu = Math.round((pico - antes) / MB);
      certo('nuvem: a memória em uso não cresce com o arquivo (pico abaixo de 150 MB)', cresceu < 150, 'pico de ' + cresceu + ' MB');
      console.log('  200 MB pela nuvem: ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s, pico de memória em uso +' + cresceu + ' MB');
    }

    // ---------- o mesmo arquivo de novo: já está lá, não grava em dobro ----------
    {
      const envio = Object.assign({}, base, { tamanho: 30 * MB, partes: Math.ceil(30 * MB / PARTE) });
      const b = bancoFalso(envio);
      const d = driveFalso({ existentes: [{ id: 'a1', name: 'backup.zip', size: String(30 * MB), md5Checksum: md5Esperado(30 * MB) }] });
      await en.gravarEnvioGrande({ db: b.db, doc: b.doc, envio, log, apagarPartes: en.apagarPartes, pastaDosGrandes: path.join(pasta, 'grandes'), usarDriveApi: true, drive: d.drive,
        enviarAoDrive: x => da.enviarArquivoRetomavel(Object.assign({}, x, { cliente: d.cliente })) });
      const fim = b.estado.atualizacoes[b.estado.atualizacoes.length - 1];
      igual('repetido: pronto, sem cliente vai para Enviados pelo nads, e avisa que já estava', [fim.status, fim.pasta, fim.jaEstava, d.e.bytes], ['pronto', '2026-12/Enviados pelo nads', true, 0]);
    }

    // ---------- nome repetido com outro conteúdo: vira "nome (2)" ----------
    {
      const envio = Object.assign({}, base, { tamanho: 30 * MB, partes: Math.ceil(30 * MB / PARTE) });
      const b = bancoFalso(envio);
      const d = driveFalso({ existentes: [{ id: 'a1', name: 'backup.zip', size: '5', md5Checksum: 'outro' }] });
      await en.gravarEnvioGrande({ db: b.db, doc: b.doc, envio, log, apagarPartes: en.apagarPartes, pastaDosGrandes: path.join(pasta, 'grandes'), usarDriveApi: true, drive: d.drive,
        enviarAoDrive: x => da.enviarArquivoRetomavel(Object.assign({}, x, { cliente: d.cliente })) });
      const fim = b.estado.atualizacoes[b.estado.atualizacoes.length - 1];
      igual('nome repetido: nunca sobrescreve', [fim.status, fim.nomeFinal, d.e.nome, d.e.bytes], ['pronto', 'backup (2).zip', 'backup (2).zip', 30 * MB]);
    }

    // ---------- faltou um pedaço: erro para a pessoa, nada no Drive, pedaços apagados ----------
    {
      const envio = Object.assign({}, base, { tamanho: 30 * MB, partes: Math.ceil(30 * MB / PARTE) });
      const b = bancoFalso(envio, { falta: 20 });
      const d = driveFalso();
      await en.gravarEnvioGrande({ db: b.db, doc: b.doc, envio, log, apagarPartes: en.apagarPartes, pastaDosGrandes: path.join(pasta, 'grandes'), usarDriveApi: true, drive: d.drive,
        enviarAoDrive: x => da.enviarArquivoRetomavel(Object.assign({}, x, { cliente: d.cliente })) });
      const fim = b.estado.atualizacoes[b.estado.atualizacoes.length - 1];
      igual('faltou pedaço: erro, sem tocar no Drive', [fim.status, fim.erro, d.e.aberto, b.estado.apagadas > 0], ['erro', 'faltam partes do arquivo', false, true]);
      igual('faltou pedaço: não sobrou arquivo no disco', fs.readdirSync(path.join(pasta, 'grandes')), []);
    }

    // ---------- o Drive fora do ar: o erro sobe (o envio espera na fila) e o disco fica limpo ----------
    {
      const envio = Object.assign({}, base, { tamanho: 30 * MB, partes: Math.ceil(30 * MB / PARTE) });
      const b = bancoFalso(envio);
      const d = driveFalso();
      let erro = '';
      try {
        await en.gravarEnvioGrande({ db: b.db, doc: b.doc, envio, log, apagarPartes: en.apagarPartes, pastaDosGrandes: path.join(pasta, 'grandes'), usarDriveApi: true, drive: d.drive,
          enviarAoDrive: async () => { throw new Error('Drive fora do ar'); } });
      } catch (e) { erro = e.message; }
      igual('Drive fora do ar: o erro sobe, os pedaços ficam no banco para tentar de novo', [erro, b.estado.apagadas, b.estado.atualizacoes.some(a => a.status === 'pronto' || a.status === 'erro')], ['Drive fora do ar', 0, false]);
      igual('Drive fora do ar: não sobrou arquivo no disco', fs.readdirSync(path.join(pasta, 'grandes')), []);
    }

    // ---------- 200 MB pelo PC (a pasta do disco) ----------
    {
      const envio = Object.assign({}, base, { cliente: 'TORNEARIA' });
      const b = bancoFalso(envio);
      const destino = path.join(pasta, 'Claudio Secretario');
      await en.gravarEnvioGrande({ db: b.db, doc: b.doc, envio, log, apagarPartes: en.apagarPartes, pastaDosGrandes: path.join(pasta, 'grandes'), usarDriveApi: false, pastaDestino: destino });
      const gravado = path.join(destino, '2026-12', 'TORNEARIA', 'backup.zip');
      const fim = b.estado.atualizacoes[b.estado.atualizacoes.length - 1];
      igual('PC: pronto', [fim.status, fim.pasta, fim.nomeFinal, fim.jaEstava], ['pronto', '2026-12/TORNEARIA', 'backup.zip', false]);
      igual('PC: o arquivo na pasta tem os 200 MB e o mesmo conteúdo', [fs.statSync(gravado).size, en.md5DoDisco(gravado)], [200 * MB, md5Esperado(200 * MB)]);
      // de novo: já está lá
      const b2 = bancoFalso(envio);
      await en.gravarEnvioGrande({ db: b2.db, doc: b2.doc, envio, log, apagarPartes: en.apagarPartes, pastaDosGrandes: path.join(pasta, 'grandes'), usarDriveApi: false, pastaDestino: destino });
      igual('PC: o mesmo arquivo de novo não grava em dobro', [b2.estado.atualizacoes[b2.estado.atualizacoes.length - 1].jaEstava, fs.readdirSync(path.dirname(gravado))], [true, ['backup.zip']]);
    }
  } catch (e) {
    falhas++; console.log('FALHOU  o teste parou: ' + (e.stack || e));
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
  console.log(falhas ? falhas + ' de ' + total + ' falharam' : 'envio grande: ' + total + ' testes passaram');
  process.exit(falhas ? 1 : 0);
})();
